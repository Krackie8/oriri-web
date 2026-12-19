/**
 * Her badges on the Profile (12-19): one row of medallions that scrolls sideways, newest first, then the next Full
 * and Big day steps as dashed outlines. Tap one and its line and date show under the row; tap again to close.
 */
import { useState } from 'react';
import { Award, Lock } from 'lucide-react';
import type { BadgeView } from '../functionClient';
import { cx } from '../bestie/kit';
import { badgeShelf, LADDER_KEYS, LADDER_NAMES } from './badgesView';
import { lockedLine } from './profileCardView';

const when = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dubai', day: 'numeric', month: 'short' });

export function Badges({ badges, className }: { badges: BadgeView[]; className?: string }) {
  const { earned, nextLocked } = badgeShelf(badges, LADDER_KEYS);
  const [open, setOpen] = useState<string | null>(null);
  const toggle = (key: string) => setOpen((o) => (o === key ? null : key));
  const picked = earned.find((b) => b.key === open);
  const detail = picked
    ? { name: picked.name, line: picked.line, when: `Earned ${when.format(new Date(picked.earnedAt))}` }
    : open && nextLocked.includes(open)
      ? { name: LADDER_NAMES[open], line: lockedLine(open), when: 'Next to earn' }
      : null;
  const item = 'w-[72px] shrink-0 snap-start text-center';
  return (
    <section className={className} aria-labelledby="wb-badges">
      <div className="flex items-baseline justify-between">
        <h2 id="wb-badges" className="text-[22px] text-wb-ink">
          Badges
        </h2>
        {earned.length > 0 && <span className="text-[13px] text-wb-taupe">{earned.length} earned</span>}
      </div>
      <ul className="-mx-5 mt-3 flex snap-x scroll-px-5 gap-3 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
        {earned.map((b) => (
          <li key={b.key} className={item}>
            <button type="button" aria-expanded={open === b.key} onClick={() => toggle(b.key)} className="wb-press wb-press--icon w-full">
              <span
                className={cx(
                  'mx-auto flex h-14 w-14 items-center justify-center rounded-full border bg-wb-gold-soft transition-[border-color,box-shadow] duration-200',
                  open === b.key ? 'border-wb-plum shadow-[0_0_0_3px_rgba(107,63,38,.12)]' : 'border-wb-gold',
                )}
              >
                <Award className="h-6 w-6 text-wb-plum" strokeWidth={1.5} aria-hidden />
              </span>
              <span className="mt-1.5 block text-[12px] leading-tight text-wb-ink">{b.name}</span>
            </button>
          </li>
        ))}
        {nextLocked.map((key) => (
          <li key={key} className={cx(item, 'text-wb-taupe')}>
            <button type="button" aria-expanded={open === key} onClick={() => toggle(key)} className="wb-press wb-press--icon w-full">
              <span
                className={cx(
                  'mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-dashed transition-[border-color] duration-200',
                  open === key ? 'border-wb-plum' : 'border-wb-tile',
                )}
              >
                <Lock className="h-4 w-4" strokeWidth={1.5} aria-hidden />
              </span>
              <span className="mt-1.5 block text-[12px] leading-tight">{LADDER_NAMES[key]}</span>
            </button>
          </li>
        ))}
      </ul>
      {detail && (
        <p role="status" className="wb-fade mt-3 rounded-[14px] bg-wb-shell px-4 py-3 text-[14px] leading-snug text-wb-soft ring-1 ring-wb-sand">
          <span className="text-wb-ink">{detail.name}.</span> {detail.line} <span className="text-wb-taupe">{detail.when}.</span>
        </p>
      )}
    </section>
  );
}
