/**
 * The drawn pictures for the iPhone install guide, one per IOS_STEPS step. They are drawn in
 * Oriri's look (no screenshots of a real phone) and are aria-hidden: the step text says it all.
 * The thing to tap is brown with a brown ring; everything else is card fill and thin lines.
 */
import React from 'react';
import { PALETTE } from '../design/palette';

const C = PALETTE;
const text = { fontFamily: 'inherit' } as const;

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <svg viewBox="0 0 220 120" width="220" height="120" aria-hidden="true" focusable="false" className="block h-auto max-w-full">
      <rect x="0.5" y="0.5" width="219" height="119" rx="14" fill={C.canvas} stroke={C.line} />
      {children}
    </svg>
  );
}

/** A grey bar standing in for words that don't matter in this step. */
const Bar = ({ x, y, w }: { x: number; y: number; w: number }) => <rect x={x} y={y} width={w} height={6} rx={3} fill={C.line} />;

const Dots = ({ cx, cy }: { cx: number; cy: number }) => (
  <>
    {[-5, 0, 5].map((d) => (
      <circle key={d} cx={cx + d} cy={cy} r={1.8} fill={C.brown} />
    ))}
  </>
);

/** 1. Safari's bottom bar, with the menu button next to the address pill circled. */
function SafariBar() {
  return (
    <Frame>
      <Bar x={22} y={18} w={130} />
      <Bar x={22} y={32} w={96} />
      <Bar x={22} y={46} w={116} />
      <rect x="10" y="70" width="200" height="38" rx="19" fill={C.card} stroke={C.line} />
      <path d="M33 81 l-7 8 l7 8" fill="none" stroke={C.ink} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      <rect x="46" y="77" width="112" height="24" rx="12" fill={C.canvas} stroke={C.line} />
      <text x="102" y="93" textAnchor="middle" fontSize="11" fill={C.muted} style={text}>
        oriri
      </text>
      <circle cx="183" cy="89" r="13" fill={C.selected} stroke={C.brown} strokeWidth={2} />
      <Dots cx={183} cy={89} />
      <circle cx="183" cy="89" r="18" fill="none" stroke={C.brown} strokeWidth={1.5} />
    </Frame>
  );
}

/** 2. The menu, with Share highlighted. */
function MenuShare() {
  return (
    <Frame>
      <rect x="40" y="10" width="140" height="100" rx="12" fill={C.card} stroke={C.line} />
      <Bar x={56} y={21} w={60} />
      <rect x="46" y="37" width="128" height="26" rx="8" fill={C.selected} stroke={C.brown} strokeWidth={2} />
      <text x="58" y="54" fontSize="12" fontWeight="600" fill={C.brown} style={text}>
        Share
      </text>
      <path d="M156 55 v-10 m-4 4 l4 -4 l4 4 M150 50 v7 h12 v-7" fill="none" stroke={C.brown} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
      <Bar x={56} y={73} w={84} />
      <line x1="46" y1="86" x2="174" y2="86" stroke={C.line} />
      <Bar x={56} y={95} w={70} />
    </Frame>
  );
}

/** 3. The share sheet's icon row, with View More highlighted. */
function ShareMore() {
  return (
    <Frame>
      <rect x="10" y="10" width="200" height="100" rx="14" fill={C.card} stroke={C.line} />
      <rect x="95" y="16" width="30" height="4" rx="2" fill={C.line} />
      {[40, 82, 124].map((cx) => (
        <g key={cx}>
          <circle cx={cx} cy={52} r={16} fill={C.canvas} stroke={C.line} />
          <Bar x={cx - 14} y={78} w={28} />
        </g>
      ))}
      <circle cx="172" cy="52" r="16" fill={C.selected} stroke={C.brown} strokeWidth={2} />
      <Dots cx={172} cy={52} />
      <circle cx="172" cy="52" r="21" fill="none" stroke={C.brown} strokeWidth={1.5} />
      <text x="172" y="90" textAnchor="middle" fontSize="10" fontWeight="600" fill={C.brown} style={text}>
        View More
      </text>
    </Frame>
  );
}

/** 4. A list row, Add to Home Screen, highlighted. */
function AddHome() {
  return (
    <Frame>
      <rect x="20" y="10" width="180" height="100" rx="12" fill={C.card} stroke={C.line} />
      <Bar x={34} y={21} w={90} />
      <rect x="26" y="37" width="168" height="26" rx="8" fill={C.selected} stroke={C.brown} strokeWidth={2} />
      <text x="36" y="54" fontSize="12" fontWeight="600" fill={C.brown} style={text}>
        Add to Home Screen
      </text>
      <rect x="168" y="43" width="14" height="14" rx="3" fill="none" stroke={C.brown} strokeWidth={1.6} />
      <path d="M175 46 v8 M171 50 h8" stroke={C.brown} strokeWidth={1.6} strokeLinecap="round" />
      <Bar x={34} y={73} w={70} />
      <line x1="26" y1="86" x2="194" y2="86" stroke={C.line} />
      <Bar x={34} y={95} w={100} />
    </Frame>
  );
}

/** 5. The sheet header with Add highlighted, and Open as Web App already on. */
function AddButton() {
  return (
    <Frame>
      <rect x="10" y="10" width="200" height="100" rx="14" fill={C.card} stroke={C.line} />
      <Bar x={22} y={28} w={30} />
      <text x="106" y="35" textAnchor="middle" fontSize="10" fontWeight="600" fill={C.ink} style={text}>
        Add to Home Screen
      </text>
      <rect x="166" y="20" width="36" height="22" rx="11" fill={C.selected} stroke={C.brown} strokeWidth={2} />
      <text x="184" y="35" textAnchor="middle" fontSize="11" fontWeight="600" fill={C.brown} style={text}>
        Add
      </text>
      <line x1="10" y1="50" x2="210" y2="50" stroke={C.line} />
      <rect x="22" y="57" width="22" height="22" rx="6" fill={C.canvas} stroke={C.line} />
      <Bar x={52} y={65} w={60} />
      <text x="22" y="100" fontSize="10" fill={C.ink} style={text}>
        Open as Web App
      </text>
      <rect x="168" y="88" width="30" height="16" rx="8" fill={C.sage} />
      <circle cx="190" cy="96" r="6" fill={C.card} />
    </Frame>
  );
}

/** One picture per IOS_STEPS step, in the same order. */
export const IOS_PICTURES = [SafariBar, MenuShare, ShareMore, AddHome, AddButton] as const;
