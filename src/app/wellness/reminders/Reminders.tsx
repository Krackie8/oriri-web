/**
 * The morning reminder on screen (DEC-038).
 * - ReminderAsk: on the Day screen once she has checked in. "Yes" turns it on for this browser;
 *   "Not now" hides it here for 14 days and records nothing. On an iPhone in Safari it shows how to
 *   add Oriri to the Home Screen instead, since iPhone only allows reminders from there.
 * - ReminderSwitch: the Profile switch for this browser.
 */
import React, { useEffect, useState } from 'react';
import { Card, PillButton } from '../bestie/kit';
import { askShows, INSTALL_GUIDE, NOT_NOW_KEY, notNowActive, REMINDER_ASK, REMINDER_SWITCH, type PushSupport } from './reminderView';
import { blocked, currentSubscription, support, turnOff, turnOn } from './pushBrowser';

function readNotNow(): string | null {
  try {
    return localStorage.getItem(NOT_NOW_KEY);
  } catch {
    return null;
  }
}

/** null until the browser has answered whether reminders are on here. */
function useReminderState() {
  const [sup] = useState<PushSupport>(() => support());
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    if (sup !== 'ready') {
      setOn(false);
      return;
    }
    currentSubscription().then((s) => live && setOn(!!s));
    return () => {
      live = false;
    };
  }, [sup]);
  return { sup, on, setOn };
}

function InstallSteps() {
  return (
    <>
      <p className="font-wb-serif text-[20px] text-wb-ink">{INSTALL_GUIDE.title}</p>
      <p className="mt-2 text-[16px] text-wb-soft">{INSTALL_GUIDE.why}</p>
      <ol className="mt-3 list-decimal space-y-1 pl-5 text-[16px] text-wb-ink">
        {INSTALL_GUIDE.steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
    </>
  );
}

export function ReminderAsk() {
  const { sup, on, setOn } = useReminderState();
  const [notNow, setNotNow] = useState(() => notNowActive(readNotNow(), new Date()));
  const [answer, setAnswer] = useState<'on' | 'blocked' | 'failed' | null>(null);
  const [busy, setBusy] = useState(false);
  if (on === null) return null;
  if (answer === null && !askShows({ support: sup, on, notNow, blocked: blocked() })) return null;

  const later = () => {
    try {
      localStorage.setItem(NOT_NOW_KEY, new Date().toISOString());
    } catch {
      /* private mode: it just asks again next time */
    }
    setNotNow(true);
  };
  const yes = async () => {
    setBusy(true);
    const r = await turnOn();
    setBusy(false);
    setAnswer(r);
    if (r === 'on') setOn(true);
  };

  return (
    <Card as="section" className="mt-6 p-5">
      {answer === 'on' ? (
        <p role="status" className="text-[15px] text-wb-soft">
          {REMINDER_ASK.on} {REMINDER_ASK.after}
        </p>
      ) : sup === 'install' ? (
        <>
          <InstallSteps />
          <div className="mt-4">
            <PillButton tone="outline" size="md" onClick={later}>
              {REMINDER_ASK.no}
            </PillButton>
          </div>
        </>
      ) : (
        <>
          <p className="font-wb-serif text-[20px] text-wb-ink">{REMINDER_ASK.title}</p>
          <p className="mt-2 text-[16px] text-wb-soft">{REMINDER_ASK.line}</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <PillButton tone="plum" size="md" disabled={busy} onClick={() => void yes()}>
              {REMINDER_ASK.yes}
            </PillButton>
            <PillButton tone="outline" size="md" disabled={busy} onClick={later}>
              {REMINDER_ASK.no}
            </PillButton>
          </div>
          {(answer === 'blocked' || answer === 'failed') && (
            <p role="alert" className="mt-3 text-[15px] text-wb-soft">
              {answer === 'blocked' ? REMINDER_ASK.blocked : REMINDER_ASK.failed}
            </p>
          )}
        </>
      )}
    </Card>
  );
}

export function ReminderSwitch({ className }: { className?: string }) {
  const { sup, on, setOn } = useReminderState();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  if (sup === 'unsupported' || on === null) return null;
  if (sup === 'install') {
    return (
      <Card as="section" className={`p-5 ${className ?? ''}`}>
        <InstallSteps />
      </Card>
    );
  }
  const flip = async () => {
    setBusy(true);
    setProblem(null);
    if (on) {
      if (await turnOff()) setOn(false);
      else setProblem(REMINDER_ASK.failed);
    } else {
      const r = await turnOn();
      if (r === 'on') setOn(true);
      else setProblem(r === 'blocked' ? REMINDER_ASK.blocked : REMINDER_ASK.failed);
    }
    setBusy(false);
  };
  return (
    <div className={className}>
      <Card className="flex items-center justify-between gap-4 px-4 py-3.5">
        <span>
          <span className="block text-[16px] text-wb-ink">{REMINDER_SWITCH.title}</span>
          <span className="block text-[14px] text-wb-taupe">
            {REMINDER_SWITCH.line} · {on ? 'On' : 'Off'}
          </span>
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label={REMINDER_SWITCH.title}
          disabled={busy}
          onClick={() => void flip()}
          className={`relative h-7 w-12 shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wb-plum focus-visible:ring-offset-2 ${on ? 'bg-wb-sage' : 'bg-[#DCD2C5]'} disabled:opacity-60`}
        >
          <span aria-hidden className={`absolute top-1 h-5 w-5 rounded-full bg-wb-shell transition-all ${on ? 'left-6' : 'left-1'}`} />
        </button>
      </Card>
      {problem && (
        <p role="alert" className="mt-3 text-[15px] text-wb-soft">
          {problem}
        </p>
      )}
    </div>
  );
}
