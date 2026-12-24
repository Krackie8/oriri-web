/**
 * Homepage: a small picture of the Day plan on a phone, in the new look (greeting, Journal date,
 * four Pillar cards, summary), with the four readable callouts as numbered cards below it. The phone
 * is decorative and aria-hidden, so its text may go below 14px; the callouts carry the words.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Meter, PillarIcon, TickMark, cx } from './kit';
import { reducedMotion } from '../design/motion';
import type { PillarKey } from './picks';
import { journalDay } from './journalDay';
import { PILLAR_NAME } from './focus';

const PLAN: { pillar: PillarKey; label: string; title: string; minutes: number; done?: boolean }[] = [
  { pillar: 'move', label: PILLAR_NAME.move, title: 'Reformer Pilates', minutes: 50, done: true },
  { pillar: 'meal', label: PILLAR_NAME.meal, title: 'Matcha & oats', minutes: 15, done: true },
  { pillar: 'mindset', label: PILLAR_NAME.mindset, title: 'Tea for Two', minutes: 20 },
  { pillar: 'meetup', label: PILLAR_NAME.meet_up, title: 'Walk-and-talk with a friend', minutes: 35 },
];
const DONE = PLAN.filter((p) => p.done).length;

/** Plays once, when the phone is half in view: the finished picks tick themselves off, so "tick it off" is shown. */
function useTicksOff() {
  const ref = useRef<HTMLDivElement>(null);
  const [done, setDone] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined' || reducedMotion()) {
      setDone(DONE);
      return;
    }
    let timers: ReturnType<typeof setTimeout>[] = [];
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        timers = Array.from({ length: DONE }, (_, i) => setTimeout(() => setDone(i + 1), 450 + i * 800));
      },
      { threshold: 0.5 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      timers.forEach(clearTimeout);
    };
  }, []);
  return { ref, done };
}

/** The Journal date card: "Today", the weekday, the date, and the seven-part week line. */
function MiniJournal() {
  const now = new Date();
  const todayIdx = (now.getDay() + 6) % 7;
  const j = journalDay(now, todayIdx, true, { done: DONE, total: PLAN.length });
  return (
    <div className="mt-2.5 rounded-[12px] border border-wb-sand bg-wb-shell px-3 pb-2.5 pt-2.5 text-center">
      <p className="text-[8px] uppercase tracking-[0.14em] text-wb-taupe">{j.tag}</p>
      <p className="mt-1 font-wb-serif text-[16px] leading-tight text-wb-ink">{j.dayName}</p>
      <p className="font-wb-serif text-[11px] leading-snug text-wb-soft">{j.dateLine}</p>
      <div className="mt-2 flex gap-[3px]">
        {Array.from({ length: 7 }, (_, i) => (
          <span key={i} className={cx('h-[4px] flex-1 rounded-full', i < todayIdx ? 'bg-wb-sage' : i === todayIdx ? 'bg-wb-plum' : 'bg-wb-sand')} />
        ))}
      </div>
    </div>
  );
}

/** The phone itself. Purely decorative: the real screens are one tap away. */
function Phone() {
  const { ref, done } = useTicksOff();
  return (
    <div ref={ref} aria-hidden className="relative mx-auto w-[236px] rounded-[40px] border-[7px] border-wb-ink bg-wb-ink">
      <div className="overflow-hidden rounded-[33px] bg-wb-paper">
        <div className="mx-auto mt-2 h-[18px] w-[76px] rounded-full bg-wb-ink" />
        <div className="px-3 pb-4 pt-3">
          <p className="font-wb-serif text-[15px] leading-tight text-wb-ink">Good morning, Layla</p>
          <p className="mt-0.5 text-[9px] text-wb-soft">Steady energy · 2 hrs · AED 100</p>

          <MiniJournal />

          <ul className="mt-2.5 space-y-1.5">
            {PLAN.map((p, i) => (
              <li key={p.title} className={cx('flex items-start gap-2 rounded-[12px] border bg-wb-shell px-2.5 py-2 transition-colors duration-200', i < done ? 'border-wb-sage' : 'border-wb-sand')}>
                <span
                  className={cx(
                    'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors duration-200',
                    i < done ? 'border-wb-sage bg-wb-sage text-wb-shell' : 'border-[#8F806F] bg-wb-shell',
                  )}
                >
                  <TickMark on={i < done} className="h-3 w-3" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1 text-[9px] uppercase tracking-[0.12em] text-wb-taupe">
                    <PillarIcon pillar={p.pillar} className="h-2.5 w-2.5 text-wb-plum" />
                    {p.label} · {p.minutes} min
                  </span>
                  <span className={cx('mt-0.5 block truncate font-wb-serif text-[13px] leading-snug transition-colors duration-200', i < done ? 'text-wb-soft' : 'text-wb-ink')}>{p.title}</span>
                </span>
              </li>
            ))}
          </ul>

          <div className="mt-2.5 rounded-[12px] border border-wb-sand bg-wb-shell px-2.5 py-2">
            <p className="text-[9px] text-wb-soft">
              {done} of {PLAN.length} done
            </p>
            <Meter pct={(done / PLAN.length) * 100} className="mt-1.5 h-[4px]" />
          </div>
        </div>
      </div>
    </div>
  );
}

const CALLOUTS = [
  'Check in with your energy, time and budget. Bestie plans the rest.',
  'Move, Meal, Me Time or Meet: pick one or more, each linked to book, cook or listen.',
  'Tick things off and watch your week build.',
  'Meet picks make time for the people who matter.',
];

export default function PhoneShowcase() {
  return (
    <section className="mt-12 bg-wb-stone py-14">
      {/* Wider than Screen so the callouts can sit 2×2 from md up. */}
      <div className="mx-auto w-full max-w-[760px] px-5">
        <Phone />
        <ol className="mx-auto mt-8 grid max-w-[720px] gap-2.5 md:grid-cols-2">
          {CALLOUTS.map((text, i) => (
            <li key={text} className="flex items-start gap-3 rounded-[14px] border border-wb-sand bg-wb-shell p-4 text-[15px] leading-snug text-wb-ink">
              <span aria-hidden className="w-3 shrink-0 font-wb-serif text-[16px] leading-snug text-wb-plum">
                {i + 1}
              </span>
              <span className="min-w-0 flex-1">{text}</span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
