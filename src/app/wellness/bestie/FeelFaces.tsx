/**
 * "How did it feel?" as three drawn faces (DEC-052): a big smile (Loved it), a small smile (It was fine)
 * and a slight frown (Not for me). Line drawings in the card's own ink, so they look the same on every
 * phone, unlike emoji. Each face is a radio with its words as the label.
 */
import { cx } from './kit';
import { pop } from '../design/motion';

export type Feel = 'loved' | 'ok' | 'skip';

const INK = '#2E2233';
const TONGUE = '#D9867A';

function Face({ feel }: { feel: Feel }) {
  return (
    <svg viewBox="0 0 24 24" className="h-[34px] w-[34px]" aria-hidden>
      <circle cx="12" cy="12" r="10.5" fill="#F3E9E0" />
      <path d="M12 1.5a10.5 10.5 0 0 1 0 21Z" fill="#E6D8CC" />
      <circle cx="12" cy="12" r="10.5" fill="none" stroke={INK} strokeWidth="1.4" />
      {feel === 'loved' && (
        <>
          <ellipse cx="8.6" cy="9.3" rx="1" ry="1.5" fill={INK} />
          <ellipse cx="15.4" cy="9.3" rx="1" ry="1.5" fill={INK} />
          <path d="M6.8 13h10.4a5.2 5.2 0 0 1-10.4 0Z" fill={INK} />
          <path d="M8.2 13.6h7.6v.9H8.2Z" fill="#fff" />
          <path d="M9.6 16.9a3.2 2 0 0 1 4.8 0a4.6 4.6 0 0 1-4.8 0Z" fill={TONGUE} />
        </>
      )}
      {feel === 'ok' && (
        <>
          <ellipse cx="8.8" cy="9.6" rx=".95" ry="1.4" fill={INK} />
          <ellipse cx="15.2" cy="9.6" rx=".95" ry="1.4" fill={INK} />
          <path d="M9.2 13.8h5.6a2.8 2.8 0 0 1-5.6 0Z" fill={INK} />
          <path d="M10.6 15.7a2 1.2 0 0 1 2.8 0a2.6 2.6 0 0 1-2.8 0Z" fill={TONGUE} />
        </>
      )}
      {feel === 'skip' && (
        <>
          <circle cx="8.8" cy="10" r="1.1" fill={INK} />
          <circle cx="15.2" cy="10" r="1.1" fill={INK} />
          <path d="M9.3 16.6q2.7-2.4 5.4 0" fill="none" stroke={INK} strokeWidth="1.4" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}

export const FEELS: { key: Feel; label: string; note: string }[] = [
  { key: 'loved', label: 'Loved it', note: 'Noted. Bestie will plan more like this.' },
  { key: 'ok', label: 'It was fine', note: 'Noted. Bestie keeps it in the mix.' },
  { key: 'skip', label: 'Not for me', note: 'Noted. Bestie will swap it next time.' },
];

/** The three faces in a row. The chosen one gets a ring; the others fade. */
export function FeelFaces({ title, feel, onFeel }: { title: string; feel?: Feel; onFeel: (f: Feel) => void }) {
  return (
    <div className="flex items-center gap-1.5" role="radiogroup" aria-label={`How ${title} felt`}>
      {FEELS.map((f) => (
        <button
          key={f.key}
          type="button"
          role="radio"
          aria-checked={feel === f.key}
          aria-label={f.label}
          title={f.label}
          onClick={(e) => {
            if (feel !== f.key) pop(e.currentTarget.firstElementChild);
            onFeel(f.key);
          }}
          className={cx(
            'wb-press wb-press--icon grid h-11 w-11 place-items-center rounded-full border-[1.5px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wb-plum',
            feel === f.key ? 'border-wb-sage bg-wb-shell opacity-100' : 'border-transparent opacity-[0.55] hover:opacity-100',
          )}
        >
          <Face feel={f.key} />
        </button>
      ))}
    </div>
  );
}
