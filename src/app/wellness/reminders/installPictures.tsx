/**
 * The drawn pictures for the iPhone install guide, one per IOS_STEPS step. They are drawn in
 * Oriri's look (no screenshots of a real phone) and are aria-hidden: the step text says it all.
 * The thing to tap is brown with a brown ring; everything else is card fill and thin lines.
 * Drawn at 260x140 so the labels show at 14px or more on a 375px phone (installPictures.test.tsx).
 */
import React from 'react';
import { PALETTE } from '../design/palette';

const C = PALETTE;
const W = 260;
const H = 140;
/** Every drawn label is fontSize={14}: the minimum from Guidelines.md, at full size. */
const label = { fontFamily: 'inherit' } as const;

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden="true" focusable="false" className="block h-auto max-w-full">
      <rect x="0.5" y="0.5" width={W - 1} height={H - 1} rx="14" fill={C.canvas} stroke={C.line} />
      {children}
    </svg>
  );
}

/** A grey bar standing in for words that don't matter in this step. */
const Bar = ({ x, y, w }: { x: number; y: number; w: number }) => <rect x={x} y={y} width={w} height={7} rx={3.5} fill={C.line} />;

const Dots = ({ cx, cy }: { cx: number; cy: number }) => (
  <>
    {[-6, 0, 6].map((d) => (
      <circle key={d} cx={cx + d} cy={cy} r={2} fill={C.brown} />
    ))}
  </>
);

/** 1. Safari's bottom bar, with the menu button next to the address pill circled. */
function SafariBar() {
  return (
    <Frame>
      <Bar x={24} y={20} w={150} />
      <Bar x={24} y={36} w={110} />
      <Bar x={24} y={52} w={134} />
      <rect x="10" y="82" width="240" height="46" rx="23" fill={C.card} stroke={C.line} />
      <path d="M34 96 l-8 9 l8 9" fill="none" stroke={C.ink} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      <rect x="50" y="91" width="136" height="28" rx="14" fill={C.canvas} stroke={C.line} />
      <text x="118" y="110" textAnchor="middle" fill={C.muted} style={label} fontSize={14}>
        oriri
      </text>
      <circle cx="216" cy="105" r="15" fill={C.selected} stroke={C.brown} strokeWidth={2} />
      <Dots cx={216} cy={105} />
      <circle cx="216" cy="105" r="20" fill="none" stroke={C.brown} strokeWidth={1.5} />
    </Frame>
  );
}

/** 2. The menu, with Share highlighted. */
function MenuShare() {
  return (
    <Frame>
      <rect x="40" y="10" width="180" height="120" rx="12" fill={C.card} stroke={C.line} />
      <Bar x={58} y={24} w={80} />
      <rect x="48" y="42" width="164" height="32" rx="8" fill={C.selected} stroke={C.brown} strokeWidth={2} />
      <text x="62" y="63" fontWeight="600" fill={C.brown} style={label} fontSize={14}>
        Share
      </text>
      <path d="M190 64 v-13 m-5 5 l5 -5 l5 5 M183 58 v8 h14 v-8" fill="none" stroke={C.brown} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
      <Bar x={58} y={86} w={104} />
      <line x1="48" y1="102" x2="212" y2="102" stroke={C.line} />
      <Bar x={58} y={113} w={88} />
    </Frame>
  );
}

/** 3. The share sheet's icon row, with View More highlighted. */
function ShareMore() {
  return (
    <Frame>
      <rect x="10" y="10" width="240" height="120" rx="14" fill={C.card} stroke={C.line} />
      <rect x="115" y="16" width="30" height="4" rx="2" fill={C.line} />
      {[44, 92, 140].map((cx) => (
        <g key={cx}>
          <circle cx={cx} cy={58} r={18} fill={C.canvas} stroke={C.line} />
          <Bar x={cx - 16} y={94} w={32} />
        </g>
      ))}
      <circle cx="202" cy="58" r="18" fill={C.selected} stroke={C.brown} strokeWidth={2} />
      <Dots cx={202} cy={58} />
      <circle cx="202" cy="58" r="23" fill="none" stroke={C.brown} strokeWidth={1.5} />
      <text x="202" y="104" textAnchor="middle" fontWeight="600" fill={C.brown} style={label} fontSize={14}>
        View More
      </text>
    </Frame>
  );
}

/** 4. A list row, Add to Home Screen, highlighted. */
function AddHome() {
  return (
    <Frame>
      <rect x="14" y="10" width="232" height="120" rx="12" fill={C.card} stroke={C.line} />
      <Bar x={34} y={24} w={110} />
      <rect x="22" y="42" width="216" height="32" rx="8" fill={C.selected} stroke={C.brown} strokeWidth={2} />
      <text x="34" y="63" fontWeight="600" fill={C.brown} style={label} fontSize={14}>
        Add to Home Screen
      </text>
      <rect x="208" y="50" width="16" height="16" rx="3" fill="none" stroke={C.brown} strokeWidth={1.8} />
      <path d="M216 54 v8 M212 58 h8" stroke={C.brown} strokeWidth={1.8} strokeLinecap="round" />
      <Bar x={34} y={86} w={90} />
      <line x1="22" y1="102" x2="238" y2="102" stroke={C.line} />
      <Bar x={34} y={113} w={124} />
    </Frame>
  );
}

/** 5. The sheet header with Add highlighted, and Open as Web App already on. */
function AddButton() {
  return (
    <Frame>
      <rect x="10" y="10" width="240" height="120" rx="14" fill={C.card} stroke={C.line} />
      <Bar x={20} y={30} w={22} />
      <text x="118" y="38" textAnchor="middle" fontWeight="600" fill={C.ink} style={label} fontSize={14}>
        Add to Home Screen
      </text>
      <rect x="196" y="20" width="46" height="26" rx="13" fill={C.selected} stroke={C.brown} strokeWidth={2} />
      <text x="219" y="38" textAnchor="middle" fontWeight="600" fill={C.brown} style={label} fontSize={14}>
        Add
      </text>
      <line x1="10" y1="56" x2="250" y2="56" stroke={C.line} />
      <rect x="22" y="64" width="24" height="24" rx="6" fill={C.canvas} stroke={C.line} />
      <Bar x={56} y={73} w={70} />
      <text x="22" y="117" fill={C.ink} style={label} fontSize={14}>
        Open as Web App
      </text>
      <rect x="204" y="102" width="34" height="20" rx="10" fill={C.sage} />
      <circle cx="228" cy="112" r="7" fill={C.card} />
    </Frame>
  );
}

/** One picture per IOS_STEPS step, in the same order. */
export const IOS_PICTURES = [SafariBar, MenuShare, ShareMore, AddHome, AddButton] as const;
