/** The thin meter under a Level. It shows how far along she is, never the count behind it. */
import React from 'react';
import { levelBarPct } from './progressView';

export function LevelBar({ points, nextAt, level }: { points: number; nextAt: number | null; level: number }) {
  if (nextAt === null) return <p className="mt-1 text-[12px] text-wb-taupe">Top Level</p>;
  const pct = levelBarPct(points, nextAt);
  return (
    <div role="progressbar" aria-label={`Progress to Level ${level + 1}`} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} className="mt-1.5 h-1 overflow-hidden rounded-full bg-wb-stone">
      <span className="wb-meter block h-full rounded-full bg-wb-plum" style={{ '--at': `${pct - 100}%` } as React.CSSProperties} />
    </div>
  );
}
