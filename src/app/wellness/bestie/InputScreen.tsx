/** 3 · Check-in in four steps: energy, focus, time, then budget + area. One question per screen. */
import React, { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Sparkles } from 'lucide-react';
import { Chip, Eyebrow, FooterBar, LoadingScreen, PillButton, ProgressBars, Tile, cx, selectedClass } from './kit';
import { JUST_PLANNED, type PlannedState } from './justPlanned';
import { FirstBreath } from './FirstBreathSheet';
import { finishMemberBreath, markVisitorSeen, shouldOfferFirstBreath, visitorSeen } from './firstBreath';
import { setDone as tickDone } from './tracker';
import { ENERGIES, TIME_CHIPS, type PlanInputs } from './engine';
import { FOCUSES, FOCUS_LINE, PILLAR_NAME, type Focus } from './focus';
import { loadInputs, saveInputs } from './state';
import { LOCALE, money } from './config';
import { ctaClick, track } from '../analytics/track';
import { withUtm } from '../analytics/utm';
import { functionClient } from '../functionClient';
import { supabase } from '../../utils/supabase/client';
import { toServerCheckIn } from './serverPlan';
import { checkInGate, seen, wantsAgain } from './returning';
import { useViewer } from './viewer';
import { MorningCard, useMorning } from './MorningCard';
import {
  ENERGY_SUB,
  STEP_TITLE,
  TIME_SUB,
  backTarget,
  canContinue,
  checkinEyebrow,
  filterAreas,
  noAreaMatch,
  parseBudget,
  statusLine,
  timeNote,
  type CheckinStep,
  type Draft,
} from './checkinFlow';

const fieldCls =
  'h-14 w-full rounded-[16px] border border-wb-tile bg-wb-shell px-4 text-[16px] text-wb-ink outline-none transition-colors duration-200 placeholder:text-wb-soft focus:border-wb-plum focus-visible:ring-2 focus-visible:ring-wb-plum';

const labelCls = 'block text-[14px] text-wb-taupe';

/** The time tiles sit three across, so they are a little tighter than the other tiles. */
const timeTileCls = 'min-h-[88px] px-3! py-3.5! [&>span:first-child]:text-[15px]! [&>span+span]:text-[13px]! [&>span+span]:leading-snug';

const backCls =
  'wb-press wb-press--icon -ml-3 inline-flex h-11 w-11 items-center justify-center rounded-full text-wb-soft hover:bg-wb-stone hover:text-wb-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wb-plum';

/** A fresh Check-in starts with nothing picked. */
const EMPTY_DRAFT: Draft = { energy: undefined, focus: [], minutes: 0, budget: null, area: '' };

const STEPS: CheckinStep[] = [0, 1, 2, 3];

/** `withTabs`: shown inside the Bestie tab, so the footer sits above the tab bar. */
export default function InputScreen({ withTabs = false }: { withTabs?: boolean }) {
  const navigate = useNavigate();
  // A Member who already has a plan today goes back to it: checking in again would replace what she
  // hasn't done yet and restart its timers. She checks in again only from her day ("Check in again").
  const again = wantsAgain(useLocation().search);
  const gate = checkInGate(seen(useViewer(again)), again);
  const morningCard = useMorning('session'); // #74: Members only; a visitor never calls
  // Answers from earlier today come back filled in; a fresh Check-in starts with nothing picked
  const [v, setV] = useState<Draft>(() => loadInputs() || EMPTY_DRAFT);
  const [customMin, setCustomMin] = useState(() => (!v.minutes || TIME_CHIPS.some((c) => c.minutes === v.minutes) ? '' : String(v.minutes)));
  const [budgetRaw, setBudgetRaw] = useState(() => (v.budget === null || LOCALE.budgetChips.includes(v.budget) ? '' : String(v.budget)));
  const [areaQuery, setAreaQuery] = useState('');
  const set = (patch: Partial<Draft>) => setV((s) => ({ ...s, ...patch }));
  const toggleFocus = (f: Focus) => set({ focus: v.focus.includes(f) ? v.focus.filter((x) => x !== f) : [...v.focus, f] });

  // Steps live in component state: the URL does not change
  const [step, setStepState] = useState<CheckinStep>(0);
  // Forward slides in from the right, back from the left; the first question is just there.
  const [move, setMove] = useState('');
  const setStep = (to: CheckinStep) => {
    setMove(to > step ? 'wb-next' : 'wb-back');
    setStepState(to);
  };
  const headingRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    // The page scrolls on <body>, so reset every scroller, then move focus to the new question
    window.scrollTo(0, 0);
    document.body.scrollTop = 0;
    document.documentElement.scrollTop = 0;
    headingRef.current?.focus({ preventScroll: true });
  }, [step]);

  const ready = canContinue(step, v);
  // The bars fill for the steps answered so far, in order
  const firstOpen = STEPS.findIndex((s) => !canContinue(s, v));
  const stepsComplete = firstOpen === -1 ? 4 : firstOpen;
  const back = backTarget(step, again, withTabs);

  const next = (e: React.FormEvent) => {
    e.preventDefault();
    if (ready && step < 3) setStep((step + 1) as CheckinStep);
  };

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // A submit error belongs to the last step: clear it when she moves between steps.
  useEffect(() => setError(''), [step]);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    // Everything is needed to curate a day that makes sense
    if (stepsComplete < 4) return;
    // Goals from the old app's answers end here: what she picked now is her focus.
    const { goals: _old, ...answers } = v;
    const inputs: PlanInputs = { ...answers, energy: v.energy!, budget: v.budget! };
    saveInputs(inputs);
    ctaClick('Curate my day', 'input');
    track('plan_inputs_done', { energy: inputs.energy, focus: inputs.focus.join(','), minutes: inputs.minutes, budget: inputs.budget, area: inputs.area || 'unset' });
    // A Member checks in with Bestie on the server, which records it (ADR-0003). A visitor's plan
    // is built in her browser, so a signed-out or not-yet-joined answer just carries on.
    setError('');
    const session = await supabase.auth.getSession().then(({ data }) => data.session).catch(() => null);
    const seen = visitorSeen();
    if (session) {
      setBusy(true);
      // She took or skipped the minute as a visitor on this device: tell Bestie, so she is not offered it again.
      const r = await functionClient.bestie.checkIn({ ...toServerCheckIn(inputs), ...(seen ? { sawFirstBreath: true } : {}) });
      setBusy(false);
      if (!r.ok) return setError('Bestie could not plan your day right now. Please try again.');
      if (r.data.outcome === 'invalid') return setError(r.data.message);
      if (r.data.outcome === 'planned' && shouldOfferFirstBreath({ isMember: true, offerFromServer: r.data.offerFirstBreath, visitorSeen: seen })) {
        return setBreath('member');
      }
    } else if (shouldOfferFirstBreath({ isMember: false, visitorSeen: seen })) {
      return setBreath('visitor');
    }
    toDay();
  };
  const toDay = (state: PlannedState = JUST_PLANNED) => navigate(withUtm('/plan/day'), { state });

  // Her one minute with Bestie, before her day. Starting it records that she was offered it; leaving it never blocks her.
  const [breath, setBreath] = useState<'member' | 'visitor' | null>(null);
  useEffect(() => {
    if (breath === 'member') void functionClient.bestie.firstBreathStart();
    if (breath === 'visitor') markVisitorSeen();
  }, [breath]);
  const breathDone = async () => {
    const who = breath;
    setBreath(null);
    if (who === 'visitor') {
      tickDone('firstbreath', true);
      return toDay({ ...JUST_PLANNED, firstBreathDone: true });
    }
    // Busy until she is on her day: a second "Curate my day" meanwhile would replace the plan and lose the arrival game.
    await finishMemberBreath(setBusy, () => functionClient.bestie.firstBreathDone(), (game) => toDay({ ...JUST_PLANNED, game }));
  };

  const breathSkip = () => {
    setBreath(null);
    toDay();
  };

  if (gate === 'day') return <Navigate to={withUtm('/plan/day')} replace />;
  if (gate === 'wait') return <LoadingScreen label="Loading your day…" />;

  const { title, sub } = STEP_TITLE[step];
  const areas = filterAreas(areaQuery, LOCALE.areas, v.area);
  const noMatch = noAreaMatch(areaQuery, LOCALE.areas);

  return (
    <form onSubmit={step < 3 ? next : submit} className="mx-auto flex min-h-[100dvh] w-full max-w-[430px] flex-col">
      {/* Below the site header: the step row (back and the step count), then the bars */}
      <div className="flex-1 px-5 pb-8 pt-20">
        <div className="flex items-center justify-between">
          {back === null ? (
            <span aria-hidden className="-ml-3 h-11 w-11" />
          ) : back === 'prev' ? (
            <button type="button" onClick={() => setStep((step - 1) as CheckinStep)} aria-label="Back" className={backCls}>
              <ArrowLeft className="h-5 w-5" strokeWidth={1.7} />
            </button>
          ) : (
            <Link to={withUtm(back)} aria-label="Back" className={backCls}>
              <ArrowLeft className="h-5 w-5" strokeWidth={1.7} />
            </Link>
          )}
          <span className="text-[14px] text-wb-taupe">{step + 1} of 4</span>
        </div>
        <div className="mt-2">
          <ProgressBars total={4} done={stepsComplete} />
        </div>

        <div key={step} className={move}>
          <Eyebrow className="mt-7">{checkinEyebrow(step)}</Eyebrow>
          <h1
            ref={headingRef}
            tabIndex={-1}
            className="mt-2 text-[30px] font-normal leading-tight text-wb-ink outline-none"
          >
            {title}
          </h1>
          <p className="mt-2 text-[16px] leading-relaxed text-wb-soft">{sub}</p>

          {step === 0 && (
            <>
              {morningCard && <MorningCard card={morningCard} />}
              {again && (
                <p className="mt-4 rounded-[12px] bg-wb-gold-soft/60 px-4 py-3 text-[14px] leading-snug text-wb-soft" role="note">
                  A new Check-in replaces what you haven’t done yet. Anything you’ve ticked stays.
                </p>
              )}
              <div className="mt-6 grid gap-2.5" role="radiogroup" aria-label="Energy">
                {ENERGIES.map((e) => (
                  <Tile key={e} title={e} sub={ENERGY_SUB[e]} selected={v.energy === e} onClick={() => set({ energy: e })} />
                ))}
              </div>
            </>
          )}

          {step === 1 && (
            <div className="mt-6 grid grid-cols-2 gap-2.5" role="group" aria-label="Your focus">
              {FOCUSES.map((f) => (
                <Tile key={f} role="checkbox" title={PILLAR_NAME[f]} sub={FOCUS_LINE[f]} className="flex flex-col justify-start" selected={v.focus.includes(f)} onClick={() => toggleFocus(f)} />
              ))}
            </div>
          )}

          {step === 2 && (
            <>
              {/* 3 x 2: five time tiles, and the sixth is her exact minutes, the same size as the rest. */}
              <div className="mt-6 grid grid-cols-3 gap-2" role="radiogroup" aria-label="Time">
                {TIME_CHIPS.map((c) => (
                  <Tile
                    key={c.label}
                    title={c.label}
                    sub={TIME_SUB[c.minutes]}
                    selected={!customMin && v.minutes === c.minutes}
                    className={timeTileCls}
                    onClick={() => {
                      setCustomMin('');
                      set({ minutes: c.minutes });
                    }}
                  />
                ))}
                <label
                  className={cx(
                    'flex cursor-text flex-col rounded-[20px] border transition-colors duration-200 focus-within:ring-2 focus-within:ring-wb-plum',
                    timeTileCls,
                    customMin ? selectedClass : 'border-wb-tile bg-wb-shell text-wb-ink',
                  )}
                >
                  <span className="block text-[15px] font-medium text-wb-ink">Your time</span>
                  <span className="mt-0.5 flex items-baseline gap-1 text-[13px] text-wb-soft">
                    <input
                      type="number"
                      inputMode="numeric"
                      min={5}
                      max={720}
                      placeholder="Tap to type"
                      aria-label="Exact minutes"
                      value={customMin}
                      onChange={(e) => {
                        const raw = e.target.value.replace(/\D/g, '').slice(0, 3);
                        setCustomMin(raw);
                        const n = Number(raw);
                        // Under 5 minutes is not a time yet, so Continue waits
                        set({ minutes: n >= 5 ? Math.min(720, n) : 0 });
                      }}
                      className={cx(customMin ? "w-[3.2ch]" : "w-full", "min-w-0 appearance-none bg-transparent text-[16px] text-wb-ink outline-none placeholder:text-[13px] placeholder:text-wb-soft [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none")}
                    />
                    {customMin && <span aria-hidden>min</span>}
                  </span>
                </label>
              </div>
              {v.minutes > 0 && (
                <p className="wb-arrive mt-4 rounded-[18px] border border-wb-sand bg-wb-shell px-4 py-3 text-[14px] leading-snug text-wb-soft">
                  {timeNote(v.minutes, v.focus)}
                </p>
              )}
            </>
          )}

          {step === 3 && (
            <>
              <p id="budget-label" className={cx(labelCls, 'mt-6')}>
                Budget
              </p>
              <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-labelledby="budget-label">
                {LOCALE.budgetChips.map((b) => (
                  <Chip
                    key={b}
                    role="radio"
                    selected={v.budget === b}
                    onClick={() => {
                      setBudgetRaw('');
                      set({ budget: b });
                    }}
                  >
                    {money(b)}
                  </Chip>
                ))}
              </div>
              <label className="mt-5 block">
                <span className={labelCls}>Or type your budget</span>
                <span className="relative mt-2 block">
                  <span aria-hidden className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[16px] text-wb-taupe">
                    {LOCALE.currency}
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="e.g. 150"
                    value={budgetRaw}
                    onChange={(e) => {
                      const n = parseBudget(e.target.value);
                      setBudgetRaw(n === null ? '' : String(n));
                      set({ budget: n });
                    }}
                    className={cx(fieldCls, 'pl-16')}
                    aria-label={`Or type your budget, in ${LOCALE.currency}`}
                  />
                </span>
              </label>

              <label className="mt-6 block">
                <span className={labelCls}>Area</span>
                <input
                  type="search"
                  placeholder="Search an area"
                  value={areaQuery}
                  onChange={(e) => setAreaQuery(e.target.value)}
                  className={cx(fieldCls, 'mt-2')}
                />
              </label>
              <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label="Area">
                {areas.map((a) => (
                  <Chip key={a} role="radio" selected={v.area === a} onClick={() => set({ area: a })}>
                    {a}
                  </Chip>
                ))}
              </div>
              {noMatch && <p role="status" className="mt-3 text-[14px] text-wb-soft">No areas match. Try another search, or pick Somewhere else.</p>}
            </>
          )}
        </div>
      </div>

      <FooterBar
        aboveTabs={withTabs}
        status={
          error ? (
            <span role="alert" className="text-wb-plum">
              {error}
            </span>
          ) : (
            statusLine(step, v)
          )
        }
      >
        <PillButton type="submit" className="flex-1" arrow={!busy} disabled={busy || !ready}>
          {busy && <Sparkles aria-hidden className="wb-waiting h-4 w-4" strokeWidth={1.6} />}
          {step < 3 ? 'Continue' : busy ? 'Bestie is planning…' : 'Curate my day'}
        </PillButton>
      </FooterBar>
      {breath && <FirstBreath onDone={breathDone} onSkip={breathSkip} />}
    </form>
  );
}
