/** The Join card for visitors: what a Member gets today, and nothing that isn't built yet (#82). */
import React from 'react';
import { Check } from 'lucide-react';
import { GoldRule, JoinLink, cx } from './kit';

/** Only what Joining gives today. Keep this list true: no weekly planning, no swipe, no paid perks. */
export const JOIN_PERKS = [
  'A plan for your day, every day, from your Check-in',
  'Your Journal keeps what you’ve done, with your photos',
  'Bestie learns what you love, if you say yes',
  'A 7:30 am nudge to check in, if you’d like one',
] as const;

export function JoinCard({ source, className }: { source: string; className?: string }) {
  return (
    <section className={cx('rounded-[20px] bg-wb-plum p-6 text-wb-paper', className)}>
      <p className="text-[12px] uppercase tracking-[0.14em] text-wb-paper/80">Free for early Members</p>
      <h2 className="mt-2 text-[28px] text-wb-paper">Bestie, every day</h2>
      <GoldRule className="mt-4" />
      <ul className="mt-4 space-y-3">
        {JOIN_PERKS.map((p) => (
          <li key={p} className="flex gap-3 text-[15px] leading-snug text-wb-paper/90">
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-wb-paper" strokeWidth={2} />
            {p}
          </li>
        ))}
      </ul>
      <JoinLink source={source} tone="ivory" className="mt-6 w-full" />
    </section>
  );
}
