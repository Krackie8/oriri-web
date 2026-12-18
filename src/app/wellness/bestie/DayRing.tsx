/** Today's plan as a graded ring: one arc per Suggestion in her Pillar's colour, her profile picture in the middle. */
import type { Grade } from '../functionClient';
import type { PlanPillar } from './engine';
import type { RingSlice } from './ringView';

const COLOUR: Record<PlanPillar, string> = {
  move: 'var(--color-wb-plum)',
  meal: 'var(--color-wb-sage)',
  mindset: 'var(--color-wb-taupe)',
  meetup: 'var(--color-wb-soft)',
};

const SIZE = 112;
const STROKE = 8;
const R = (SIZE - STROKE) / 2;
const C = 2 * Math.PI * R;

export function DayRing({ slices, doneCount, line, grade, closed, photoUrl }: { slices: RingSlice[]; doneCount: number; line: string; grade: Grade | null; closed: boolean; photoUrl?: string | null }) {
  const n = slices.length;
  const gap = n > 1 ? 6 : 0;
  const arc = C / n - gap;
  // Closed: Light is the soft colours, Full the full colours, Big gold. Open: finished arcs full, the rest faint.
  const opacityOf = (done: boolean) => (closed ? (grade === 'light' ? 0.55 : 1) : done ? 1 : 0.2);
  return (
    <div className="relative shrink-0" style={{ width: SIZE, height: SIZE }} role="img" aria-label={line}>
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="h-full w-full -rotate-90">
        {slices.map((s, i) => (
          <circle
            key={s.id}
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={R}
            fill="none"
            stroke={closed && grade === 'big' ? 'var(--color-wb-gold)' : COLOUR[s.pillar]}
            strokeWidth={STROKE}
            strokeLinecap="round"
            strokeDasharray={`${Math.max(arc, 0.01)} ${C - Math.max(arc, 0.01)}`}
            strokeDashoffset={-(i * C) / n}
            opacity={opacityOf(s.done)}
            className="transition-opacity duration-500 ease-(--wb-ease-out) motion-reduce:transition-none"
          />
        ))}
      </svg>
      <span className="absolute inset-0 flex items-center justify-center">
        {photoUrl ? (
          <img src={photoUrl} alt="" className="h-[76px] w-[76px] rounded-full object-cover" />
        ) : (
          <span className="font-wb-serif text-[24px] tabular-nums leading-none text-wb-ink">
            {doneCount}
            <span className="text-wb-taupe">/{n}</span>
          </span>
        )}
      </span>
    </div>
  );
}
