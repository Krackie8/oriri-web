/**
 * Her Profile's spider chart (#73, restyled 12-19): her Levels now, filled gold to plum with a dot on each, over
 * her Levels 30 days ago as a dashed gold outline, on warm round rings.
 */
import { useId } from 'react';
import type { PillarNumbers } from '../functionClient';
import { PALETTE } from '../design/palette';
import { CHART_AXES, PILLAR_LABEL, chartPoints } from './progressView';

const R = 100;
const PAD = 66;
const angle = (i: number) => -Math.PI / 2 + (i * Math.PI) / 2;

export function SpiderChart({ levels, levels30, className }: { levels: PillarNumbers; levels30?: PillarNumbers; className?: string }) {
  const id = useId().replace(/:/g, '');
  const label = CHART_AXES.map((p) => `${PILLAR_LABEL[p]} Level ${levels[p]}`).join(', ');
  const dots = chartPoints(levels, R).split(' ').map((pt) => pt.split(',').map(Number));
  return (
    <svg viewBox={`${-PAD} ${-PAD} ${2 * R + 2 * PAD} ${2 * R + 2 * PAD}`} role="img" aria-label={`Your Levels: ${label}`} className={className} style={{ overflow: 'visible' }}>
      <defs>
        <radialGradient id={`fill${id}`} cx="50%" cy="50%" r="60%">
          <stop offset="0%" stopColor="#E9D9C2" stopOpacity="0.9" />
          <stop offset="100%" stopColor={PALETTE.brown} stopOpacity="0.55" />
        </radialGradient>
        <radialGradient id={`disc${id}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={PALETTE.card} />
          <stop offset="100%" stopColor="#F3EADF" />
        </radialGradient>
      </defs>
      <circle cx={R} cy={R} r={R} fill={`url(#disc${id})`} stroke={PALETTE.tileLine} strokeWidth={1} />
      {[2.5, 5, 7.5].map((v) => (
        <circle key={v} cx={R} cy={R} r={(R * v) / 10} fill="none" stroke={PALETTE.line} strokeWidth={1} />
      ))}
      {CHART_AXES.map((p, i) => (
        <line key={p} x1={R} y1={R} x2={R + R * Math.cos(angle(i))} y2={R + R * Math.sin(angle(i))} stroke={PALETTE.line} strokeWidth={1} />
      ))}
      {levels30 && (
        <polygon points={chartPoints(levels30, R)} fill="none" stroke="#C9BBA9" strokeWidth={1.5} strokeDasharray="3 4" strokeLinejoin="round" />
      )}
      <polygon
        className="wb-bloom"
        style={{ transformOrigin: `${R}px ${R}px` }}
        points={chartPoints(levels, R)}
        fill={`url(#fill${id})`}
        stroke={PALETTE.brown}
        strokeWidth={1.75}
        strokeLinejoin="round"
      />
      {dots.map(([x, y], i) => (
        <circle key={i} className="wb-bloom" style={{ transformOrigin: `${R}px ${R}px` }} cx={x} cy={y} r={4} fill={PALETTE.brown} stroke={PALETTE.card} strokeWidth={2} />
      ))}
      {CHART_AXES.map((p, i) => {
        const x = R + (R + 26) * Math.cos(angle(i));
        const y = R + (R + 26) * Math.sin(angle(i));
        return (
          <text
            key={p}
            x={x + (i === 1 ? -14 : i === 3 ? 14 : 0)}
            y={y + (i === 0 ? -2 : i === 2 ? 10 : 4)}
            textAnchor={i === 1 ? 'start' : i === 3 ? 'end' : 'middle'}
            fill={PALETTE.label}
            style={{ fontSize: 12, letterSpacing: '0.06em' }}
          >
            {PILLAR_LABEL[p].toUpperCase()}
          </text>
        );
      })}
    </svg>
  );
}
