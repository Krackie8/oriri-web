/** Her badges on the Profile: the ones she has earned, then outlines for the next Full and Big day steps. */
import { Award, Lock } from 'lucide-react';
import type { BadgeView } from '../functionClient';
import { Card } from '../bestie/kit';
import { badgeShelf, LADDER_KEYS, LADDER_NAMES } from './badgesView';

const when = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dubai', day: 'numeric', month: 'short' });

export function Badges({ badges, className }: { badges: BadgeView[]; className?: string }) {
  const { earned, nextLocked } = badgeShelf(badges, LADDER_KEYS);
  return (
    <section className={className} aria-labelledby="wb-badges">
      <h2 id="wb-badges" className="text-[22px] text-wb-ink">
        Badges
      </h2>
      <ul className="mt-3 grid grid-cols-2 gap-2">
        {earned.map((b) => (
          <Card as="li" key={b.key} className="p-3">
            <Award className="h-5 w-5 text-wb-plum" strokeWidth={1.5} aria-hidden />
            <p className="mt-1.5 text-[15px] text-wb-ink">{b.name}</p>
            <p className="mt-0.5 text-[13px] leading-snug text-wb-soft">{b.line}</p>
            <p className="mt-1 text-[12px] text-wb-taupe">{when.format(new Date(b.earnedAt))}</p>
          </Card>
        ))}
        {nextLocked.map((key) => (
          <li key={key} className="rounded-[18px] border border-dashed border-wb-sand p-3 text-wb-taupe">
            <Lock className="h-5 w-5" strokeWidth={1.5} aria-hidden />
            <p className="mt-1.5 text-[15px]">{LADDER_NAMES[key]}</p>
            <p className="text-[12px]">Not yet</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
