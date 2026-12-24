/** 4 · The day: she joins Oriri free first (or already has), then the whole day shows here. */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ArrowUpRight, CalendarHeart, Camera, Check, ChevronDown, Clock, Heart, Lock, MapPin, Shuffle, SkipForward, Sparkles, Sun } from 'lucide-react';
import { FeelFaces, type Feel } from './FeelFaces';
import { feelNote } from './feelNote';
import { dayCopy, learnsIntro, learnsStepOn, learnsSteps } from './dayCopy';
import { dayFooterStatus } from './dayFooter';
import { dayKey, doneOn, mirrorTick, saveToday, setDone as saveDone, tickedToday } from './tracker';
import { journalDay, weekOf } from './journalDay';
import { journalDate, journalSummary } from './journalView';
import { Card, Eyebrow, FooterBar, LoadingScreen, PillButton, PillLink, PillarIcon, Reveal, Screen, StepHeader, JoinLink, TickMark, aboveTabBar, btnClass, cx, useSettling } from './kit';
import { pop, ripple, swipeStep } from '../design/motion';
import { justPlanned, plannedState, withoutGame } from './justPlanned';
import { FIRST_BREATH_ID, withFirstBreath } from './firstBreath';
import { buildPlan, chooseItem, describeTime, dropPick, money, swapItem, type Plan, type PlanItem, type PlanLink } from './engine';
import * as wellnessApi from '../../utils/wellnessApi';
import type { StepsistersMoment } from '../../utils/wellnessApi';
import { getUnlocked, loadInputs } from './state';
import { functionClient, type JournalEntry, type GameProgress, type Progress, type RingState, type ServerDayPlan, type SuggestionChange, type SwapOption } from '../functionClient';
import { GameMoment } from './GameMoment';
import { momentsFrom, type Moment } from './momentQueue';
import { choiceOf, choiceOfSwap } from './swapView';
import { ChoiceList } from './ChoiceList';
import { emptyLine, moreLine, namesOf, pickHeading, whoseCard, type Focus } from './focus';
import { fromServerPlan } from './serverPlan';
import { PlacesNearYou } from './PlacesNearYou';
import { nextWent, wentOf, type WentMap } from './wentView';
import { ELSEWHERE, WENT_QUESTION, travelLine } from './placesCopy';
import { toCleanJpeg } from './photo';
import { readyLabel } from './proofView';
import { MorningCard, WrapUpHeader, useMorning } from './MorningCard';
import { MarketingAsk } from '../profile/Choices';
import { ReminderAsk } from '../reminders/Reminders';
import { isWrapUpTime, wrapUpView } from './morningView';
import { CHECK_IN_AGAIN } from './returning';
import { useViewer } from './viewer';
import { DayRing } from './DayRing';
import { ringView } from './ringView';
import { ctaClick, track } from '../analytics/track';
import { withUtm } from '../analytics/utm';
import { MEETUPS_PATH } from './meetupLinks';
import { useAdmin } from '../../hooks/useAdmin';
import { SuggestSpot } from './SuggestSheet';

/** What `busy` and the note hold while she chooses: there may be no card to hang them on. */
const CHOOSING = 'choosing';

/** Her minute with Bestie, which is never one of her picks. A Member's carries it as its slug, a visitor's as its id. */
const isBreath = (i: PlanItem) => (i.slug ?? i.id) === FIRST_BREATH_ID;

export default function DayScreen() {
  const viewer = useViewer();
  if (viewer.kind === 'checking') return <LoadingScreen label="Loading your day…" />;
  if (viewer.kind === 'member') {
    if (!viewer.plan) return <Navigate to={withUtm('/plan/inputs')} replace />;
    return <DayView server={viewer.plan} photoUrl={viewer.photoUrl} />;
  }
  return <DayView />;
}

function DayView({ server, photoUrl }: { server?: ServerDayPlan; photoUrl?: string | null }) {
  const isMember = !!server;
  const inputs = useMemo(() => {
    if (!server) return loadInputs();
    const c = server.checkIn;
    const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
    return { energy: cap(c.energy), focus: c.focus ?? [], minutes: c.minutes, budget: c.budgetAed, area: c.area } as ReturnType<typeof loadInputs> & object;
  }, [server]);
  // The plan, plus what the visitor swapped or chose this session. A Member's plan comes from Bestie.
  // Straight from the Check-in it may carry her first minute with Bestie: a Member's `game`, or a visitor's tick.
  const location = useLocation();
  const navigate = useNavigate();
  const arrived = plannedState(location.state);
  const [plan, setPlan] = useState<Plan | null>(() => {
    if (server) return fromServerPlan(server);
    const own = inputs ? loadChanged(inputs) || buildPlan(inputs) : null;
    return own && { ...own, items: withFirstBreath(own.items, !!arrived.firstBreathDone || tickedToday(FIRST_BREATH_ID)) };
  });
  // What a visitor has ticked today, from this device's log (Tap & track).
  const [done, setDone] = useState<Record<string, boolean>>(() => (isMember || !plan ? {} : Object.fromEntries(plan.items.filter((i) => tickedToday(i.id)).map((i) => [i.id, true]))));
  // A Member's ring is the server's, from the newest reply; a visitor's is worked out in the browser.
  const [ring, setRing] = useState<RingState | null>(arrived.game?.ring ?? server?.ring ?? null);
  const [swapNote, setSwapNote] = useState<{ id: string; text: string } | null>(null);
  // A visitor's own change to her plan, kept for this visit.
  const change = (next: Plan): Plan => {
    if (inputs) saveChanged(inputs, next);
    setPlan(next);
    return next;
  };
  const swap = (id: string) => {
    if (!inputs || !plan) return;
    const skipped = loadSkipped();
    const next = swapItem(inputs, plan, id, skipped);
    if (!next) {
      setSwapNote({ id, text: 'That’s the only pick that fits your time and budget right now.' });
      return;
    }
    saveSkipped([...skipped, id]);
    change(next);
    const added = next.items.find((x) => !plan.items.some((y) => y.id === x.id));
    setSwapNote(added ? { id: added.id, text: 'Swapped. As a member, Bestie remembers what you swap out.' } : null);
    track('plan_item_swap', { from: id, to: added?.id || '' });
  };
  // A Member swaps by picking from up to three that still fit, or skips; Bestie records both (#71).
  const [choices, setChoices] = useState<{ id: string; options: SwapOption[] } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const tryAgain = (id: string, what: string) => setSwapNote({ id, text: `Bestie could not ${what} right now. Please try again.` });
  const changed = (id: string) => setSwapNote({ id, text: 'This one has changed. Reload the page to see your latest plan.' });
  const openChoices = async (id: string) => {
    setSwapNote(null);
    setChoices(null);
    setBusy(id);
    const r = await functionClient.bestie.options(id);
    setBusy(null);
    if (!r.ok) return tryAgain(id, 'find other choices');
    if (r.data.outcome !== 'options') return changed(id);
    if (!r.data.options.length) return setSwapNote({ id, text: 'Nothing else fits your time and budget today.' });
    setChoices({ id, options: r.data.options });
    track('plan_item_swap_open', { from: id, choices: r.data.options.length });
  };
  const applied = (id: string, r: Awaited<ReturnType<typeof functionClient.bestie.skip>>, what: string): Plan | null => {
    if (!r.ok) {
      tryAgain(id, what);
      return null;
    }
    const d: SuggestionChange = r.data;
    if (d.outcome !== 'planned') {
      changed(id);
      return null;
    }
    const next = fromServerPlan(d.plan);
    showProgress(null, d.game);
    setPlan(next);
    setRing(d.game?.ring ?? d.plan.ring ?? null);
    return next;
  };
  const pick = async (id: string, o: SwapOption) => {
    setBusy(id);
    const r = await functionClient.bestie.swap(id, o.catalogueItemId);
    setBusy(null);
    setChoices(null);
    const next = applied(id, r, 'swap');
    if (!next) return;
    const added = next.items.find((x) => !plan?.items.some((y) => y.id === x.id));
    setSwapNote(added ? { id: added.id, text: 'Swapped. Bestie will remember what you passed on.' } : null);
    track('plan_item_swap', { from: id, to: o.slug });
  };
  // One Pillar picked: her card, with what else she may choose instead. The first minute is never that card, and a card retired
  // during the day leaves the choices alone.
  const planned = plan?.items.filter((i) => !isBreath(i)) ?? [];
  const card = planned[0] as PlanItem | undefined;
  // The choices go once she ticks: the server leaves them out, and a visitor's come back if she unticks.
  const others = card && done[card.id] ? [] : (plan?.choices ?? []);
  const only = inputs?.focus.length === 1 && (card || others.length) ? { pillar: inputs.focus[0], pick: card, choices: others, whose: whoseCard(card) } : null;
  // After she chooses, or wants none of it, the button she used is gone: the focus moves to the top of her plan, and `said` is read out.
  const [said, setSaid] = useState('');
  const topRef = useRef<HTMLHeadingElement & HTMLParagraphElement>(null);
  const [toTop, setToTop] = useState(0);
  useEffect(() => {
    if (toTop) topRef.current?.focus();
  }, [toTop]);
  const choose = async (id: string) => {
    if (!only || !inputs || !plan) return;
    const from = only.pick?.id ?? '';
    setSwapNote(null);
    setSaid('');
    let next: Plan | null;
    if (isMember) {
      setBusy(CHOOSING);
      const r = await functionClient.bestie.choose(id);
      setBusy(null);
      next = applied(CHOOSING, r, 'change that');
    } else next = change(chooseItem(inputs, plan, id));
    if (!next) return;
    const now = next.items.find((x) => x.id === id);
    setSaid(now ? `${now.title} is now your plan.` : '');
    setToTop((n) => n + 1);
    track('plan_item_choose', { from, to: id });
  };
  const skip = async (id: string) => {
    setSwapNote(null);
    setChoices(null);
    setBusy(id);
    const r = await functionClient.bestie.skip(id);
    setBusy(null);
    const next = applied(id, r, 'skip');
    if (!next) return;
    if (next.items.every(isBreath)) setToTop((n) => n + 1);
    track('plan_item_skip', { item: id });
  };
  const noneToday = (id: string) => {
    if (isMember) return skip(id);
    if (plan) change(dropPick(plan));
    setToTop((n) => n + 1);
    track('plan_item_skip', { item: id });
  };
  // A Member completes with light Proof (#72): a tick. A Mindset's optional thought earns its points (DEC-052).
  // Bestie checks the time gate and the caps on the server; refusals come back gentle, and a quiet flag never shows.
  const [journalKey, setJournalKey] = useState(0);
  // Moments (#73 and the daily game): the ring closing, a Level, a Status, a badge. Played one at a time, from every server reply.
  const [moments, setMoments] = useState<{ id: number; queue: Moment[] } | null>(null);
  const momentId = useRef(0);
  const ringRef = useRef<RingState | null>(ring);
  ringRef.current = ring;
  const play = (queue: Moment[]) => {
    if (queue.length) setMoments({ id: ++momentId.current, queue });
  };
  // Call before the reply's ring is shown: `ringRef` still holds the ring she had, so a ring moment plays only when it newly closes.
  const showProgress = (p: Progress | null, game: GameProgress | undefined, undone = false) => {
    if (!undone) play(momentsFrom(p, game ?? null, !!ringRef.current?.closed));
  };
  // The first minute with Bestie comes straight from the Check-in: play its moments (a badge) once.
  const arrivalPlayed = useRef(false);
  useEffect(() => {
    if (arrivalPlayed.current) return;
    arrivalPlayed.current = true;
    play(momentsFrom(null, arrived.game ?? null, false));
    // Played: take `game` out of this history entry, so a reload or Back does not play it again. The ring she holds now stays.
    if (arrived.game) navigate(location.pathname + location.search + location.hash, { replace: true, state: withoutGame(location.state) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const showServerPlan = (p: ServerDayPlan, game?: GameProgress) => {
    setPlan(fromServerPlan(p));
    setRing(game?.ring ?? p.ring ?? null);
    setJournalKey((k) => k + 1);
  };
  // Bestie has saved the tick: keep a copy in this device's log too, so the Journal week shows it.
  const mirror = (p: ServerDayPlan, id: string, on: boolean) => mirrorTick(fromServerPlan(p).items, inputs?.focus ?? [], id, on);
  const completeItem = async (item: PlanItem) => {
    setSwapNote(null);
    setChoices(null);
    setBusy(item.id);
    const r = await functionClient.bestie.complete(item.id);
    setBusy(null);
    if (!r.ok) return tryAgain(item.id, 'save that');
    const d = r.data;
    if (d.outcome === 'planned') {
      mirror(d.plan, item.id, true);
      showProgress(d.progress, d.game);
      showServerPlan(d.plan, d.game);
      track('plan_item_done', { item: item.id, done: true });
      if (d.progress.moment) track('status_moment', { tier: d.progress.moment.tier, shape: d.progress.moment.shape });
      return;
    }
    if (d.outcome === 'refused') {
      const ready = d.reason === 'tooSoon' ? readyLabel(d.readyAt, new Date()) : null;
      return setSwapNote({ id: item.id, text: ready ? `${ready}. Give it the time it takes, then tick it off.` : d.message });
    }
    changed(item.id);
  };
  const undoItem = async (item: PlanItem) => {
    const c = item.proof?.done;
    if (!c) return;
    setSwapNote(null);
    setBusy(item.id);
    const r = await functionClient.bestie.undo(c.completionId);
    setBusy(null);
    if (!r.ok) return tryAgain(item.id, 'undo that');
    if (r.data.outcome === 'planned') {
      mirror(r.data.plan, item.id, false);
      showProgress(r.data.progress, r.data.game, true);
      showServerPlan(r.data.plan, r.data.game);
      track('plan_item_done', { item: item.id, done: false });
      return;
    }
    setSwapNote({ id: item.id, text: 'That can only be undone on the day you ticked it.' });
  };
  const memberTick = (item: PlanItem) => {
    if (item.proof?.done) return undoItem(item);
    return completeItem(item);
  };
  // Her thought on a ticked Mindset, now or later today: it earns the points (DEC-052).
  const reflectItem = async (item: PlanItem, text: string) => {
    const c = item.proof?.done;
    if (!c) return;
    setSwapNote(null);
    setBusy(item.id);
    const r = await functionClient.bestie.reflect(c.completionId, text);
    setBusy(null);
    if (!r.ok) return tryAgain(item.id, 'save your thought');
    const d = r.data;
    if (d.outcome === 'planned') {
      showProgress(d.progress, undefined);
      showServerPlan(d.plan);
      setSwapNote({ id: item.id, text: 'Saved. Points added to Mindset.' });
      track('plan_item_thought', { item: item.id });
      if (d.progress.moment) track('status_moment', { tier: d.progress.moment.tier, shape: d.progress.moment.shape });
      return;
    }
    if (d.outcome === 'refused') return setSwapNote({ id: item.id, text: d.message });
    changed(item.id);
  };
  const addPhoto = async (item: PlanItem, file: File) => {
    const c = item.proof?.done;
    if (!c) return;
    setSwapNote(null);
    setBusy(item.id);
    const jpeg = await toCleanJpeg(file);
    const r = jpeg ? await functionClient.bestie.addPhoto(c.completionId, jpeg) : null;
    setBusy(null);
    if (!jpeg) return setSwapNote({ id: item.id, text: 'Bestie could not read that photo. Try another one.' });
    if (!r || !r.ok) return tryAgain(item.id, 'save the photo');
    if (r.data.outcome === 'refused') return setSwapNote({ id: item.id, text: r.data.message });
    if (r.data.outcome !== 'saved') return changed(item.id);
    setJournalKey((k) => k + 1);
    setSwapNote({ id: item.id, text: 'Saved privately to your Journal, with its location removed.' });
    track('plan_item_photo', { item: item.id });
  };
  // Log today's plan; ticks for items no longer in it go
  useEffect(() => {
    if (!plan || !inputs || isMember) return;
    const ids = saveToday(plan.items, inputs.focus);
    setDone(Object.fromEntries(ids.map((id) => [id, true])));
  }, [plan, inputs]);
  // A Member (signed in and joined) always sees her plan.
  const [unlockedFor] = useState<string | null>(() => (isMember ? 'member' : getUnlocked()));
  // Admins (Ren) can preview any plan without using up a free day
  const { isAdmin } = useAdmin();

  // Straight from the Check-in, the picks arrive one after another. Any other visit shows them at once.
  const fresh = justPlanned(useLocation().state);
  const settling = useSettling();

  const event = useTodayEvent();
  // #74: her morning card, and from 18:00 (or when she asks) the evening Wrap-up. Refreshed after a tick.
  const memberDoneCount = isMember && plan ? plan.items.filter((i) => i.proof?.done).length : 0;
  const morningCard = useMorning(isMember ? 'member' : 'never', memberDoneCount);
  const [wrapAsked, setWrapAsked] = useState(false);
  // No cards: no ring, and nothing to wrap up.
  const empty = !plan?.items.length;
  const evening = isMember && (wrapAsked || isWrapUpTime(new Date()));
  const wrapUp = evening && !empty;
  // How each pick felt. A visitor's stays on her device; a Member's is Bestie's (DEC-068), shown at once and
  // put back if it could not be saved. `null` is one she took back.
  const [feel, setFeel] = useState<Record<string, Feel | null>>(() => (isMember ? {} : loadFeel()));
  const [feelNotes, setFeelNotes] = useState<Record<string, string>>({});
  const feelTap = useRef<Record<string, number>>({});
  // What Bestie last confirmed for a pick: a tap that fails goes back to this, never to an earlier unsaved tap.
  const feelSaved = useRef<Record<string, Feel | null>>({});
  // One at a time, so two quick taps are saved in the order she made them.
  const feelQueue = useRef<Promise<unknown>>(Promise.resolve());
  const feelOf = (item: PlanItem): Feel | undefined => (item.id in feel ? feel[item.id] : item.feel) ?? undefined;
  const rate = async (item: PlanItem, f: Feel | null) => {
    const { id } = item;
    const say = (text: string) => setFeelNotes((n) => ({ ...n, [id]: text }));
    const keep = () => {
      const log = loadFeel();
      if (f) log[id] = f;
      else delete log[id];
      saveFeel(log);
    };
    setFeel((x) => ({ ...x, [id]: f }));
    track('plan_item_feel', { item: id, feel: f ?? 'none' });
    if (!isMember) {
      keep();
      return say(feelNote(f, 'visitor'));
    }
    say('');
    // Only her latest tap on this pick may speak: an earlier reply that arrives late is ignored.
    const tap = (feelTap.current[id] = (feelTap.current[id] ?? 0) + 1);
    const sent = feelQueue.current.then(() => functionClient.bestie.feel(id, f));
    feelQueue.current = sent.catch(() => null);
    const r = await sent;
    if (r.ok && r.data.outcome === 'saved') feelSaved.current[id] = f;
    if (feelTap.current[id] !== tap) return;
    if (r.ok && r.data.outcome === 'saved') {
      keep();
      return say(feelNote(f, r.data.learns ? 'learns' : 'saved'));
    }
    setFeel((x) => ({ ...x, [id]: id in feelSaved.current ? feelSaved.current[id] : (item.feel ?? null) }));
    say('Bestie could not save that right now. Please try again.');
  };

  // Taps on a venue or the search link are logged and never block the link: a failure is ignored.
  const placeTap = (item: PlanItem, placeId: string | null) => {
    if (isMember) void Promise.resolve()
      .then(() => functionClient.bestie.placeTap(item.id, placeId))
      .catch(() => null);
  };
  // "Where did you go?": the answer saved on the server, or the one she just gave here (saved at once, taken back if it could not be).
  const [went, setWent] = useState<WentMap>({});
  const answerWent = async (item: PlanItem, choice: string) => {
    const completionId = item.completionId ?? item.proof?.done?.completionId;
    if (!completionId) return;
    const before = wentOf(went, completionId, item.proof?.done?.went ?? null);
    const next = nextWent(before, choice);
    setWent((w) => ({ ...w, [completionId]: next }));
    const arg = next === null ? null : next === 'elsewhere' ? ('elsewhere' as const) : { placeId: next };
    const r = await functionClient.bestie.went(completionId, arg).catch(() => null);
    if (!r || !r.ok) setWent((w) => ({ ...w, [completionId]: before }));
  };

  if (!inputs || !plan || (!isMember && (!inputs.area || !inputs.focus.length))) return <Navigate to={withUtm('/plan/inputs')} replace />;

  const unlocked = !!unlockedFor || isAdmin;
  const doneMap: Record<string, boolean> = isMember ? Object.fromEntries(plan.items.filter((i) => i.proof?.done).map((i) => [i.id, true])) : done;
  const doneCount = Object.values(doneMap).filter(Boolean).length;
  const toggle = (id: string) => {
    const on = !done[id];
    const ids = saveDone(id, on);
    setDone(Object.fromEntries(ids.map((x) => [x, true])));
    track('plan_item_done', { item: id, done: on });
  };

  const chips = [inputs.energy + ' energy', ...namesOf(inputs.focus), money(inputs.budget), inputs.area && inputs.area !== 'Somewhere else' ? inputs.area : null].filter(Boolean) as string[];
  // A Member's day is recorded: a new Check-in replaces what she hasn't done yet, so she asks for it on purpose.
  const editTo = isMember ? CHECK_IN_AGAIN : '/plan/inputs';
  const editLabel = isMember ? 'Check in again' : 'Edit';
  // A visitor who wanted none of it gets a plan again, even with the same answers.
  const startOver = isMember || planned.length ? undefined : forgetChanged;
  /** In place of her cards when there are none: why, and the way back to the Check-in. */
  const nothingPlanned = (
    <Card className="mt-3 p-5">
      <p ref={topRef} tabIndex={-1} className="text-[16px] leading-relaxed text-wb-ink outline-none">
        {emptyLine(plan.note)}
      </p>
      <PillLink to={editTo} size="md" className="mt-4" onClick={startOver}>
        Check in again
      </PillLink>
    </Card>
  );
  const chipRow = (withEdit: boolean) => (
    <div className="mt-4 flex flex-wrap gap-2">
      {chips.map((c) => (
        <span key={c} className="rounded-full border border-wb-sand bg-wb-shell px-3.5 py-1.5 text-[14px] text-wb-soft">
          {c}
        </span>
      ))}
      {withEdit && (
        <Link to={withUtm(editTo)} className="rounded-full px-2 py-1.5 text-[14px] text-wb-plum underline underline-offset-4">
          {editLabel}
        </Link>
      )}
    </div>
  );

  // Free trial: email first, then the whole day shows here straight away.
  if (!unlocked) {
    return (
      <Screen className="pb-20">
        <StepHeader
          back="/plan/inputs"
          step={2}
          total={2}
          title="Almost there."
          sub={planned.length ? `${planned.length} ${planned.length === 1 ? 'pick' : 'picks'} · ${describeTime(plan.minutes)}` : undefined}
        />
        {chipRow(planned.length > 0)}
        {planned.length ? <JoinGate /> : nothingPlanned}
        <p className="mt-8 text-center text-[14px] leading-relaxed text-wb-taupe">Suggestions based on your answers, not medical advice.</p>
      </Screen>
    );
  }

  const view = ringView(plan.items, (id) => !!doneMap[id], ring, isMember);
  // A Member's ring is closed only when the server says so; a visitor's once her day has a grade.
  const ringShown = { ...view, closed: isMember ? !!ring?.closed : view.grade !== null };

  const more = only?.whose === 'bestie' ? moreLine(only.choices.length) : null;
  // While she may choose, that takes the place of Swap and Skip on the pick.
  const choosing = (i: PlanItem) => !!only?.choices.length && i === only.pick;
  const byOpen = wrapUpView(plan.items, (i) => !!doneMap[i.id]);
  const rows = only?.pick ? [only.pick, ...plan.items.filter((i) => i !== only.pick)] : wrapUp ? [...byOpen.open, ...byOpen.done] : plan.items;

  const choiceRow = only && only.choices.length > 0 && (
    <li className="wb-arrive">
      <ChoiceList
        title={only.pick ? undefined : 'These still fit your day'}
        options={only.choices.map(choiceOf)}
        onPick={choose}
        onNone={only.pick && (() => noneToday(only.pick!.id))}
        busy={busy === CHOOSING || (!!only.pick && busy === only.pick.id)}
      />
      {swapNote?.id === CHOOSING && (
        <p key={swapNote.text} className="wb-arrive mt-1 text-[14px] text-wb-taupe" role="status">
          {swapNote.text}
        </p>
      )}
    </li>
  );

  return (
    <Screen className={settling ? 'wb-settling' : undefined}>
      <PlannerHeader isMember={isMember} done={doneCount} total={plan.items.length} />
      <LearnsYou inputs={inputs} isMember={isMember} day={morningCard?.day} />
      {chipRow(false)}
      {isAdmin && !unlockedFor && <p className="mt-3 rounded-[12px] bg-wb-gold-soft/60 px-4 py-2 text-[14px] text-wb-soft">Admin preview: no email needed, nothing is saved.</p>}

      {!isMember ? (
        <Affirmation energy={inputs.energy} />
      ) : wrapUp ? (
        <WrapUpHeader summary={byOpen.summary} streak={morningCard?.streak ?? null} />
      ) : (
        !evening && morningCard && <MorningCard card={morningCard} />
      )}

      <p aria-live="polite" className="sr-only">
        {said}
      </p>

      {!planned.length && !only && nothingPlanned}

      {!empty && (
        <Card className={cx('mt-3 flex items-center gap-4 px-4 py-3.5 transition-colors duration-500', ringShown.closed && 'border-wb-sage! bg-wb-sage-mist!')}>
          <DayRing {...ringShown} photoUrl={isMember ? photoUrl : null} />
          <div className="min-w-0 text-[14px] text-wb-soft">
            <p className="font-wb-serif text-[20px] leading-snug text-wb-ink">{ringShown.line}</p>
            <p className="mt-1">{describeTime(plan.minutes)} in total</p>
          </div>
        </Card>
      )}

      {only ? (
        <>
          <h2 ref={topRef} tabIndex={-1} className="mt-8 scroll-mt-24 text-[24px] text-wb-ink outline-none">
            {pickHeading(only.pillar, only.whose)}
          </h2>
          {more && <p className="mt-1 text-[15px] text-wb-soft">{more}</p>}
        </>
      ) : (
        !empty && (
          <>
            <h2 className="mt-8 text-[24px] text-wb-ink">{wrapUp ? 'Your day' : 'Today’s plan'}</h2>
            <p className="mt-1 text-[15px] text-wb-soft">
              {wrapUp ? 'What’s still open comes first. What you’ve done is below, and you can undo a mis-tap.' : 'Do these in any order. Tap a place to open it in Maps.'}
            </p>
            {planned.length > 0 && plan.note && <p className="mt-2 text-[15px] text-wb-soft">{plan.note}</p>}
          </>
        )
      )}
      <ul hidden={empty && !choiceRow} className={cx('mt-4 space-y-3', fresh && settling && 'wb-fresh')}>
        {!only?.pick && choiceRow}
        {rows.map((item) => (
          <React.Fragment key={item.id}>
            <PlanRow
              item={item}
              done={!!doneMap[item.id]}
              onToggle={() => (isMember ? memberTick(item) : toggle(item.id))}
              ready={isMember && !item.proof?.done ? readyLabel(item.proof?.readyAt, new Date()) : null}
              proof={
                isMember && item.proof?.done ? (
                  <>
                    {item.proof.needsReflection && <Thought saved={item.proof.done.reflection ?? null} busy={busy === item.id} onSave={(text) => reflectItem(item, text)} />}
                    <PhotoAdd busy={busy === item.id} onFile={(f) => addPhoto(item, f)} />
                  </>
                ) : undefined
              }
              feel={feelOf(item)}
              feelNote={feelNotes[item.id]}
              onFeel={(f) => rate(item, f)}
              onPlaceTap={(placeId) => placeTap(item, placeId)}
              went={wentOf(went, item.completionId ?? item.proof?.done?.completionId, item.proof?.done?.went ?? null)}
              onWent={(choice) => answerWent(item, choice)}
              onSwap={isMember ? (choosing(item) ? undefined : () => openChoices(item.id)) : only || isBreath(item) ? undefined : () => swap(item.id)}
              onSkip={isMember && !choosing(item) ? () => skip(item.id) : undefined}
              busy={busy === item.id || (choosing(item) && busy === CHOOSING)}
              choices={
                choices?.id === item.id ? (
                  <div className="mt-3 rounded-[14px] bg-wb-paper px-3 py-3">
                    <ChoiceList
                      title="Pick one instead. Each still fits your day."
                      none="Keep this one"
                      options={choices.options.map(choiceOfSwap)}
                      onPick={(to) => {
                        const o = choices.options.find((x) => x.catalogueItemId === to);
                        if (o) void pick(item.id, o);
                      }}
                      onNone={() => setChoices(null)}
                      busy={busy === item.id}
                    />
                  </div>
                ) : undefined
              }
              note={swapNote?.id === item.id ? swapNote.text : undefined}
            />
            {choosing(item) && choiceRow}
          </React.Fragment>
        ))}
      </ul>

      {/* "Know a good spot?": only for signed-in Members, quiet, under the plan. */}
      {isMember && <SuggestSpot />}

      {moments && <GameMoment key={moments.id} queue={moments.queue} onEmpty={() => setMoments(null)} />}


      {/* DEC-029: marketing is asked once, after she completes her whole Day plan. */}
      {isMember && <MarketingAsk items={plan.items.map((i) => ({ done: !!doneMap[i.id] }))} />}

      {/* DEC-038: once she has checked in, ask once whether to remind her each morning. */}
      {isMember && <ReminderAsk />}

      {isMember && (
        <div className="mt-6">
          <PillLink to="/profile" tone="outline" size="md">
            Your Profile
          </PillLink>
        </div>
      )}

      {isMember && <MemberJournal refreshKey={journalKey} />}

      {event && <TodayEvent event={event} />}

      {unlockedFor === 'member' ? null : <JoinPrompt />}

      <p className="mt-8 text-center text-[14px] leading-relaxed text-wb-taupe">Suggestions based on your answers, not medical advice.</p>

      {/* Sticks just above the fixed tab bar, which already pads for the phone's safe area. An empty plan has its own link. */}
      {(!empty || only) && (
        <div className={cx('sticky z-30 -mx-5 mt-6', aboveTabBar)}>
          <FooterBar safeArea={false} status={!planned.length ? null : dayFooterStatus(doneCount, plan.items.length, wrapUp, isMember)}>
            <PillLink to={editTo} tone="outline" size="md" className="flex-1" onClick={startOver}>
              {editLabel}
            </PillLink>
            {isMember && !wrapUp && !empty && (
              <PillButton size="md" className="flex-1" onClick={() => setWrapAsked(true)}>
                Wrap up my day
              </PillButton>
            )}
          </FooterBar>
        </div>
      )}
    </Screen>
  );
}

/** The member planner look (greeting, Journal date, today's list), open for today only on the free trial. */
function PlannerHeader({ isMember, done, total }: { isMember: boolean; done: number; total: number }) {
  const today = useMemo(() => new Date(), []);
  const copy = dayCopy(isMember);
  const days = useMemo(() => weekOf(today), [today]);
  const todayIdx = (today.getDay() + 6) % 7;
  const [day, setDay] = useState(todayIdx);
  const [move, setMove] = useState('');
  const ticks = useMemo(() => days.map((d) => doneOn(dayKey(d))), [days, done]);
  const j = journalDay(today, day, isMember, day === todayIdx ? { done, total } : ticks[day]);
  const prevRef = useRef<HTMLButtonElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const go = (next: number) => {
    if (next < 0 || next > 6) return;
    setMove(next > day ? 'wb-next' : 'wb-back');
    setDay(next);
    if (next > todayIdx) track('trial_locked_day', { day: next });
    // The pressed arrow turns disabled at the week's ends: keep focus on the other one, never on the page.
    if (next === 0) nextRef.current?.focus();
    if (next === 6) prevRef.current?.focus();
  };
  const backToToday = () => {
    setMove(todayIdx > day ? 'wb-next' : 'wb-back');
    flushSync(() => setDay(todayIdx));
    // This button is gone now: keep the focus in the card, on an arrow that still works.
    (todayIdx === 0 ? nextRef : prevRef).current?.focus();
  };
  // On a phone, a sideways swipe on the card moves a day, like the arrows.
  const touch = useRef<{ x: number; y: number } | null>(null);
  const onTouchEnd = (e: React.TouchEvent) => {
    const from = touch.current;
    touch.current = null;
    const t = e.changedTouches[0];
    const step = from && t ? swipeStep(t.clientX - from.x, t.clientY - from.y) : 0;
    if (step) go(day + step);
  };
  const arrow =
    'wb-press wb-press--icon flex h-11 w-11 flex-none items-center justify-center rounded-full border border-wb-sand bg-wb-shell text-[20px] text-wb-soft hover:border-wb-plum hover:text-wb-plum focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wb-plum disabled:pointer-events-none disabled:opacity-40';
  return (
    <div className="pt-24">
      <span className="inline-flex items-center gap-1.5 rounded-full border border-wb-gold/70 px-3 py-1 text-[14px] text-wb-plum">
        <Sparkles className="h-3.5 w-3.5 text-wb-plum" strokeWidth={1.5} /> {copy.badge}
      </span>
      <h1 className="mt-5 text-[36px] leading-[1.08] text-wb-ink">{greeting()}.</h1>
      <p className="mt-2 text-[16px] text-wb-soft">Here's your day, planned around you.</p>

      <Card className="mt-6 px-3.5 pb-3.5 pt-4">
        <div
          aria-live="polite"
          onTouchStart={(e) => {
            touch.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
          }}
          onTouchEnd={onTouchEnd}
        >
          <div className="flex items-center gap-2">
            <button ref={prevRef} type="button" aria-label="Previous day" disabled={day === 0} onClick={() => go(day - 1)} className={arrow}>
              <span aria-hidden>‹</span>
            </button>
            <div key={day} className={cx('flex-1 text-center font-wb-serif', move)}>
              <Eyebrow className="mb-1.5 font-wb-sans">{j.tag}</Eyebrow>
              <span className="block text-[28px] leading-[1.1] text-wb-ink">{j.dayName}</span>
              <span className="mt-0.5 block text-[18px] leading-[1.3] text-wb-soft">{j.dateLine}</span>
            </div>
            <button ref={nextRef} type="button" aria-label="Next day" disabled={day === 6} onClick={() => go(day + 1)} className={arrow}>
              <span aria-hidden>›</span>
            </button>
          </div>
          <div className="mt-3.5 flex gap-[5px]" aria-hidden>
            {days.map((_, i) => (
              <i
                key={i}
                className={cx(
                  'block h-1.5 flex-1 rounded-md transition-colors duration-200',
                  i === todayIdx ? 'bg-wb-plum' : i < todayIdx && (ticks[i]?.done ?? 0) > 0 ? 'bg-wb-sage' : 'bg-[#E4DACC]',
                  i === day && i !== todayIdx && 'ring-[1.5px] ring-wb-ink',
                )}
              />
            ))}
          </div>
          {j.locked ? (
            <div className="wb-fade mt-4 text-center">
              <Lock className="mx-auto h-5 w-5 text-wb-plum" strokeWidth={1.5} />
              <p className="mt-2 font-wb-serif text-[20px] text-wb-ink">{j.lockedTitle}</p>
              <p className="mt-1 text-[15px] text-wb-soft">{j.lockedBody}</p>
              <div className="mt-4 flex flex-col items-center gap-1">
                {j.showJoin && <JoinLink source="trial_locked_day" className="w-full" />}
                <button type="button" onClick={backToToday} className="flex h-11 items-center text-[15px] text-wb-plum underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wb-plum">
                  Back to today
                </button>
              </div>
            </div>
          ) : (
            <p className="mt-3 text-center text-[14px] text-wb-soft">{j.note}</p>
          )}
        </div>
      </Card>
    </div>
  );
}

const AFFIRMATIONS: Record<string, string> = {
  Low: 'Rest is part of the plan. Gentle still counts.',
  Steady: 'Small steps, done often, are how you change.',
  High: 'You have the energy today. Spend it on you.',
};

/** The daily affirmation that greets you after checking in. */
function Affirmation({ energy }: { energy: string }) {
  return (
    <Card className="wb-rise mt-5 rounded-l-[4px] border-l-[3px] border-l-wb-plum px-[18px] py-4">
      <Eyebrow>Today’s affirmation</Eyebrow>
      <p className="mt-1 font-wb-serif text-[19px] leading-[1.35] text-wb-ink">{AFFIRMATIONS[energy] || AFFIRMATIONS.Steady}</p>
    </Card>
  );
}

/** A Stepsisters event happening today, if there is one (never part of the checklist). */
function useTodayEvent() {
  const [event, setEvent] = useState<StepsistersMoment | null>(null);
  useEffect(() => {
    let live = true;
    const today = wellnessApi.toDateKey(new Date());
    wellnessApi.getMoments().then((r) => {
      if (!live || !r.ok || !r.data) return;
      setEvent(r.data.find((m) => m.type !== 'recap' && m.date === today) || null);
    });
    return () => {
      live = false;
    };
  }, []);
  return event;
}

function TodayEvent({ event }: { event: StepsistersMoment }) {
  const url = event.link || MEETUPS_PATH;
  const time = event.startTime ? new Date(`2000-01-01T${event.startTime}`).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase() : '';
  return (
    <Card as="section" className="mt-4 border-wb-gold/50 bg-wb-gold-soft/60 p-5">
      <Eyebrow className="inline-flex items-center gap-1.5">
        <CalendarHeart className="h-4 w-4 text-wb-plum" strokeWidth={1.5} /> Happening today · Stepsisters
      </Eyebrow>
      <p className="mt-2 font-wb-serif text-[20px] leading-snug text-wb-ink">{event.title}</p>
      <p className="mt-1 text-[14px] text-wb-soft">{[time, event.location, 'Free'].filter(Boolean).join(' · ')}</p>
      <div className="mt-4">
        <ActionLink link={{ label: 'Join the event', url }} onClick={() => track('plan_event_click', { title: event.title })} />
      </div>
    </Card>
  );
}

/** A follow-through button (an outline pill): internal path or external link (new tab). */
function ActionLink({ link, onClick }: { link: PlanLink; onClick?: () => void }) {
  const cls =
    'group wb-press relative inline-flex h-9 items-center gap-1 rounded-full border border-wb-plum px-3.5 text-[14px] text-wb-plum before:absolute before:inset-x-0 before:-inset-y-1 before:content-[""] hover:bg-wb-stone focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wb-plum';
  return link.url.startsWith('/') ? (
    <Link to={withUtm(link.url)} onClick={onClick} className={cls}>
      {link.label} <ArrowUpRight className="h-4 w-4 transition-transform duration-200 group-hover:-translate-y-px group-hover:translate-x-px" strokeWidth={1.7} />
    </Link>
  ) : (
    <a href={link.url} target="_blank" rel="noopener noreferrer" onClick={onClick} className={cls}>
      {link.label} <ArrowUpRight className="h-4 w-4 transition-transform duration-200 group-hover:-translate-y-px group-hover:translate-x-px" strokeWidth={1.7} />
    </a>
  );
}

/* What a visitor swaps or chooses is kept for this visit only (sessionStorage), tied to the answers it was made for. */
const CHANGED_KEY = 'wb_plan_swapped_v1';
const SKIP_KEY = 'wb_plan_skipped_v1';
function loadChanged(i: object): Plan | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(CHANGED_KEY) || 'null');
    return v && v.inputs === JSON.stringify(i) ? v.plan : null;
  } catch {
    return null;
  }
}
function saveChanged(i: object, plan: Plan) {
  try {
    sessionStorage.setItem(CHANGED_KEY, JSON.stringify({ inputs: JSON.stringify(i), plan }));
  } catch {
    /* private mode */
  }
}
function forgetChanged() {
  try {
    sessionStorage.removeItem(CHANGED_KEY);
  } catch {
    /* private mode */
  }
}
function loadSkipped(): string[] {
  try {
    return JSON.parse(sessionStorage.getItem(SKIP_KEY) || '[]');
  } catch {
    return [];
  }
}
function saveSkipped(v: string[]) {
  try {
    sessionStorage.setItem(SKIP_KEY, JSON.stringify(v));
  } catch {
    /* private mode */
  }
}

const FEEL_KEY = 'wb_plan_feel_v1';
function loadFeel(): Record<string, Feel> {
  try {
    return JSON.parse(localStorage.getItem(FEEL_KEY) || '{}');
  } catch {
    return {};
  }
}
function saveFeel(v: Record<string, Feel>) {
  try {
    localStorage.setItem(FEEL_KEY, JSON.stringify(v));
  } catch {
    /* private mode */
  }
}

/** What a member's Bestie learns over the first weeks, starting from today's answers. */
function LearnsYou({ inputs, isMember, day }: { inputs: { energy: string; focus: Focus[]; minutes: number; area: string }; isMember: boolean; day?: number }) {
  const intro = learnsIntro(isMember, day);
  if (!intro) return null;
  const on = isMember ? learnsStepOn(day ?? 1) : 0;
  const steps = learnsSteps(inputs.energy, describeTime(inputs.minutes), inputs.focus);
  return (
    <section className="mt-4 rounded-[18px] bg-wb-sage-mist px-[18px] py-4 text-wb-mist-ink" aria-labelledby="learns-title">
      <p className="inline-flex items-center gap-1.5 text-[12px] uppercase tracking-[0.14em] text-[#5C6B52]">
        <Sparkles className="h-4 w-4" strokeWidth={1.5} aria-hidden /> A planner that learns you
      </p>
      <p id="learns-title" className="mt-1.5 font-wb-serif text-[18px] leading-[1.35]">
        {intro}
      </p>
      <ol className="mt-3 space-y-2">
        {steps.map((s, i) => (
          <li key={s.day} className="flex gap-2.5">
            <span className={cx('flex h-6 w-[62px] shrink-0 items-center justify-center rounded-full border text-[14px]', i === on ? 'border-[#5C6B52] bg-[#5C6B52] text-wb-shell' : 'border-[#B7C4A9]')}>
              {s.day}
            </span>
            <span className="text-[14px] leading-[1.45]">{s.text}</span>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-[14px]">Try it: tick a pick when you’ve done it and tell Bestie how it felt.</p>
    </section>
  );
}

function PlanRow({
  item,
  done,
  onToggle,
  feel,
  feelNote: said,
  onFeel,
  onPlaceTap,
  went,
  onWent,
  onSwap,
  onSkip,
  busy,
  choices,
  note,
  ready,
  proof,
}: {
  item: PlanItem;
  done: boolean;
  onToggle: () => void;
  ready?: string | null;
  proof?: React.ReactNode;
  feel?: Feel;
  /** What Bestie says back after a tap on the heart or a face. */
  feelNote?: string;
  onFeel: (f: Feel | null) => void;
  onPlaceTap: (placeId: string | null) => void;
  /** Where she said she went: a place id, 'elsewhere', or null. */
  went: string | null;
  onWent: (choice: string) => void;
  onSwap?: () => void;
  onSkip?: () => void;
  busy?: boolean;
  choices?: React.ReactNode;
  note?: string;
}) {
  // A tap is answered at once: the circle waits while Bestie saves, then the tick draws and one ring leaves it.
  const [tapped, setTapped] = useState(false);
  const ring = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (busy || !tapped) return;
    if (done) ripple(ring.current);
    setTapped(false);
  }, [busy, done, tapped]);
  const waiting = !!busy && tapped;
  return (
    <Card as="li" className={cx('wb-arrive p-4', done && '!border-wb-sage')}>
      <div className="flex gap-3.5">
        <button
          type="button"
          role="checkbox"
          aria-checked={done}
          aria-label={done && item.proof ? `Undo ${item.title}` : `Mark ${item.title} as done`}
          aria-busy={waiting}
          onClick={() => {
            setTapped(true);
            onToggle();
          }}
          disabled={busy}
          className={cx(
            "wb-press wb-press--icon relative flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full border-[1.5px] before:absolute before:-inset-[9px] before:content-[''] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wb-plum focus-visible:ring-offset-2",
            done ? 'border-wb-sage bg-wb-sage' : waiting ? 'border-wb-sage bg-wb-sage-mist' : 'border-[#8F806F] bg-wb-shell hover:border-wb-plum',
            waiting && 'wb-waiting',
          )}
        >
          <span ref={ring} aria-hidden className="pointer-events-none absolute -inset-[1.5px] rounded-full border-2 border-wb-sage opacity-0" />
          <TickMark on={done} className="h-[18px] w-[18px] text-wb-shell" />
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[12px] uppercase tracking-[0.14em] text-wb-taupe">
              <PillarIcon pillar={item.pillar} className="h-4 w-4 text-wb-plum" />
              {item.label}
            </span>
          </div>
          <p className={cx('mt-1.5 font-wb-serif text-[19px] leading-[1.25] transition-colors duration-200', done ? 'text-wb-soft line-through decoration-wb-soft/50' : 'text-wb-ink')}>{item.title}</p>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] text-wb-soft">
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" strokeWidth={1.6} />
              {item.minutes} min
            </span>
            {item.placeScope == null && (
              <span className="inline-flex min-w-0 items-start gap-1">
                <MapPin className="mt-[3px] h-3.5 w-3.5 shrink-0" strokeWidth={1.6} />
                <span>{item.venue}</span>
              </span>
            )}
            {item.placeScope != null && (item.travelMin ?? 0) > 0 && <span>{travelLine(item.travelMin ?? 0)}</span>}
          </p>
          {item.placeScope != null && <PlacesNearYou item={item} onTap={onPlaceTap} />}
          {item.placeScope == null && item.venueNote && <p className="mt-1.5 text-[14px] text-wb-taupe">{item.venueNote}</p>}
          {ready && <p className="mt-1.5 text-[14px] text-wb-taupe">{ready}</p>}
          {item.timing && (
            <p className="mt-1.5 flex items-start gap-1 text-[14px] text-wb-soft">
              <Sun className="mt-[3px] h-3.5 w-3.5 shrink-0 text-wb-plum" strokeWidth={1.6} />
              <span>{item.timing}</span>
            </p>
          )}
          <p className="mt-2 text-[14px] leading-snug text-wb-taupe">
            <span className="font-medium text-wb-soft">Why this for you: </span>
            {item.reason}
          </p>
          {item.steps && (
            <ol className="mt-3 space-y-1.5 rounded-[14px] bg-wb-paper px-4 py-3">
              {item.steps.map((st, n) => (
                <li key={st} className="flex gap-2.5 text-[14px] text-wb-soft">
                  <span className="text-wb-plum">{n + 1}.</span>
                  {st}
                </li>
              ))}
            </ol>
          )}
          {done && (
            <Reveal>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-[16px] bg-wb-paper px-3.5 py-2">
                <p className="text-[14px] text-wb-soft">How did it feel?</p>
                <FeelFaces title={item.title} feel={feel} onFeel={onFeel} />
              </div>
              {item.proof?.done && (item.places?.length ?? 0) > 0 && (
                <div role="group" aria-label={WENT_QUESTION} className="mt-2 rounded-[16px] bg-wb-paper px-3.5 py-2">
                  <p className="text-[14px] text-wb-soft">{WENT_QUESTION}</p>
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    {[...(item.places ?? []).map((p) => ({ key: p.id, label: p.name })), { key: 'elsewhere', label: ELSEWHERE }].map((c) => (
                      <button
                        key={c.key}
                        type="button"
                        aria-pressed={went === c.key}
                        onClick={() => onWent(c.key)}
                        className={cx(
                          'wb-press min-h-[36px] rounded-full border px-3 text-[14px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wb-plum',
                          went === c.key ? 'border-wb-sage bg-wb-sage text-wb-shell' : 'border-[#8F806F] text-wb-soft hover:border-wb-plum',
                        )}
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </Reveal>
          )}
          {item.links.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {item.links.map((l) => (
                <ActionLink key={l.url} link={l} onClick={() => track('plan_item_click', { pillar: item.pillar, title: item.title, action: l.label })} />
              ))}
            </div>
          )}
          {/* DEC-052: the card's actions are icons. The heart is "Loved it", before or after she ticks. */}
          <div className="mt-3 flex items-center gap-1 border-t border-wb-sand/60 pt-2">
            <IconAction
              label={feel === 'loved' ? 'Loved it. Tap to undo' : 'Plan more like this'}
              pressed={feel === 'loved'}
              onClick={(e) => {
                if (feel !== 'loved') pop(e.currentTarget.firstElementChild);
                onFeel(feel === 'loved' ? null : 'loved');
              }}
              className={feel === 'loved' ? 'text-[#B5543F]' : 'text-wb-plum'}
            >
              <Heart className="h-[22px] w-[22px]" strokeWidth={1.6} fill={feel === 'loved' ? 'currentColor' : 'none'} />
            </IconAction>
            <span className="flex-1" />
            {onSwap && !done && (
              <IconAction label="Swap for something else" onClick={onSwap} disabled={busy} className="text-wb-plum">
                <Shuffle className="h-[21px] w-[21px]" strokeWidth={1.6} />
              </IconAction>
            )}
            {onSkip && !done && (
              <IconAction label="Skip today" onClick={onSkip} disabled={busy} className="text-wb-taupe">
                <SkipForward className="h-[21px] w-[21px]" strokeWidth={1.6} />
              </IconAction>
            )}
          </div>
          {said && (
            <p key={said} className="wb-arrive text-[14px] text-wb-taupe" role="status">
              {said}
            </p>
          )}
          {choices && <Reveal>{choices}</Reveal>}
          {proof && <Reveal>{proof}</Reveal>}
          {note && (
            <p key={note} className="wb-arrive mt-1 text-[14px] text-wb-taupe" role="status">
              {note}
            </p>
          )}
        </div>
      </div>
    </Card>
  );
}

/** A round icon button with its name for screen readers and as a tooltip (DEC-052). */
function IconAction({ label, onClick, disabled, pressed, className, children }: { label: string; onClick: (e: React.MouseEvent<HTMLButtonElement>) => void; disabled?: boolean; pressed?: boolean; className?: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      className={cx('wb-press wb-press--icon relative grid h-10 w-10 place-items-center rounded-full before:absolute before:-inset-0.5 before:content-[""] hover:bg-wb-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wb-plum disabled:opacity-50', className)}
    >
      {children}
    </button>
  );
}

/**
 * A ticked Mindset's optional thought (DEC-052): the tick alone is done but earns no points; one line on
 * what stayed with her earns them. She can add it later the same day. Once saved, it shows here.
 */
function Thought({ saved, busy, onSave }: { saved: string | null; busy?: boolean; onSave: (text: string) => void }) {
  const [value, setValue] = useState('');
  if (saved)
    return (
      <div className="mt-3 rounded-[14px] bg-wb-paper px-3 py-3">
        <p className="text-[14px] text-wb-soft">Your thought</p>
        <p className="mt-1 text-[15px] leading-snug text-wb-ink">“{saved}”</p>
      </div>
    );
  const ok = value.trim().length > 0;
  return (
    <div className="mt-3 rounded-[14px] bg-wb-paper px-3 py-3">
      <label className="block text-[14px] text-wb-soft" htmlFor="wb-thought">
        Add a thought <span className="text-wb-taupe">(optional, earns points)</span>
      </label>
      <textarea
        id="wb-thought"
        value={value}
        maxLength={280}
        rows={2}
        placeholder="One line on what stayed with you"
        onChange={(e) => setValue(e.target.value)}
        className="mt-2 w-full resize-none rounded-[12px] border border-wb-plum/20 bg-wb-shell px-3 py-2 text-[16px] text-wb-ink placeholder:text-wb-taupe/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wb-plum"
      />
      <div className="mt-2 flex items-center gap-4">
        <PillButton onClick={() => onSave(value)} disabled={!ok || busy}>
          Save thought
        </PillButton>
        <span className="ml-auto text-[14px] tabular-nums text-wb-taupe">{value.length}/280</span>
      </div>
    </div>
  );
}

/** An optional photo for something she has done: private, location removed, no points (DEC-003). */
function PhotoAdd({ busy, onFile }: { busy?: boolean; onFile: (f: File) => void }) {
  return (
    <label className={cx('mt-3 inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full px-1 text-[14px] text-wb-plum underline-offset-4 hover:underline', busy && 'pointer-events-none opacity-50')}>
      <Camera className="h-4 w-4" strokeWidth={1.6} /> Add a photo
      <span className="text-wb-taupe">(optional · private · location removed)</span>
      <input
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) onFile(f);
        }}
      />
    </label>
  );
}

/**
 * Her Journal (#72). Closed, it is a short summary; "View all" opens the last 30 days with her Reflections
 * and photos, and "Show earlier" adds older ones. Only she sees it.
 */
function MemberJournal({ refreshKey }: { refreshKey: number }) {
  const [recent, setRecent] = useState<JournalEntry[] | null>(null);
  const [older, setOlder] = useState<JournalEntry[]>([]);
  const [more, setMore] = useState(false);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    functionClient.bestie.journal().then((r) => {
      if (!live) return;
      const j = r.ok && r.data.outcome === 'entries' ? r.data : null;
      setRecent(j?.entries ?? []);
      // Once she has opened older pages, only they know whether there is more.
      setOlder((o) => {
        if (!o.length) setMore(j?.earlier ?? false);
        return o;
      });
    });
    return () => {
      live = false;
    };
  }, [refreshKey]);
  if (!recent || (!recent.length && !more && !older.length)) return null;

  const entries = [...recent, ...older];
  const showEarlier = async () => {
    setBusy(true);
    setNote(null);
    const r = await functionClient.bestie.journal(entries.at(-1)?.completedAt ?? new Date().toISOString());
    setBusy(false);
    if (!r.ok || r.data.outcome !== 'entries') return setNote('Bestie could not load earlier days right now. Please try again in a moment.');
    const page = r.data;
    setOlder((o) => [...o, ...page.entries]);
    setMore(page.earlier);
  };
  const removePhoto = async (id: string) => {
    const r = await functionClient.bestie.deletePhoto(id);
    const gone = r.ok && r.data.outcome === 'deleted';
    setNote(gone ? 'Photo removed.' : 'Bestie could not remove that photo right now.');
    if (!gone) return;
    const without = (list: JournalEntry[]) => list.map((e) => (e.completionId === id ? { ...e, photoUrl: null } : e));
    setRecent((l) => l && without(l));
    setOlder(without);
  };
  const summary = journalSummary(recent, new Date());
  return (
    <section className="mt-8" aria-labelledby="wb-journal">
      <h2 id="wb-journal" className="text-[24px] text-wb-ink">
        Your Journal
      </h2>
      <Card className="mt-3 p-4">
        <p className="text-[16px] text-wb-ink">{summary.counts}</p>
        {summary.latest && <p className="mt-1 text-[15px] text-wb-soft">{summary.latest}</p>}
        <p className="mt-1 text-[14px] text-wb-taupe">Only you can see this.</p>
        <button
          type="button"
          aria-expanded={open}
          aria-controls="wb-journal-all"
          onClick={() => setOpen((o) => !o)}
          className={cx(btnClass('outline', 'md'), 'mt-3 w-full')}
        >
          {open ? 'Close' : 'View all'}
          <ChevronDown aria-hidden className={cx('h-4 w-4 transition-transform duration-200 ease-(--wb-ease-out) motion-reduce:transition-none', open && 'rotate-180')} strokeWidth={1.7} />
        </button>
      </Card>
      <div id="wb-journal-all" hidden={!open} className="wb-arrive">
        <ul className="mt-3 space-y-3">
          {entries.map((e) => (
            <Card as="li" key={e.completionId} className="p-4">
              <Eyebrow>{journalDate(e.completedAt)}</Eyebrow>
              <p className="mt-1 font-wb-serif text-[18px] leading-snug text-wb-ink">{e.title}</p>
              {e.reflection && <p className="mt-1.5 text-[15px] leading-snug text-wb-soft">“{e.reflection}”</p>}
              {e.photoUrl && (
                <div className="mt-3">
                  <img src={e.photoUrl} alt={`Your photo for ${e.title}`} className="max-h-64 rounded-[12px] object-cover" loading="lazy" />
                  <button type="button" onClick={() => removePhoto(e.completionId)} className="mt-1 h-9 px-1 text-[14px] text-wb-taupe underline-offset-4 hover:underline">
                    Remove photo
                  </button>
                </div>
              )}
            </Card>
          ))}
        </ul>
        {more && (
          <PillButton tone="outline" size="md" className="mt-3 w-full" disabled={busy} onClick={() => void showEarlier()}>
            {busy ? 'Loading…' : 'Show earlier'}
          </PillButton>
        )}
        <p className="mt-2 text-[14px] text-wb-taupe" role="status">
          {note}
        </p>
      </div>
    </section>
  );
}

/** The Free day sign-up is now Join (#69): her plan stays on this phone and shows again once she has joined. */
function JoinGate() {
  return (
    <Card as="section" className="mt-6 p-6">
      <Sparkles className="h-5 w-5 text-wb-plum" strokeWidth={1.4} />
      <h2 className="mt-3 text-[26px]">Your day is ready</h2>
      <p className="mt-2 text-[16px] leading-relaxed text-wb-soft">Join Oriri free to keep your plan. Bestie plans a new one every day.</p>
      <PillLink to="/join" className="mt-5 w-full" arrow onClick={() => ctaClick('Join free to keep your plan', 'free_day')}>
        Join free to keep your plan
      </PillLink>
    </Card>
  );
}

/** A visitor who has seen her day: Joining is free and gets her a new plan every day (#82). */
function JoinPrompt() {
  return (
    <section className="mt-4 rounded-[18px] bg-wb-plum p-6 text-wb-paper">
      <h2 className="text-[26px] text-wb-paper">Want this every day?</h2>
      <p className="mt-2 text-[15px] leading-relaxed text-wb-paper/85">Join Oriri free. Check in each morning and Bestie plans your day.</p>
      <JoinLink source="day_sent" tone="ivory" className="mt-6 w-full" />
    </section>
  );
}

/** Good morning, afternoon or evening, by the phone's clock. */
const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
};
