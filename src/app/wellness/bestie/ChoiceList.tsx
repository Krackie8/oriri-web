/** What she could do instead: the choices for her one Pillar, and the Swap panel on a card. Never a price (DEC-026). */
import type { Choice } from './swapView';

export function ChoiceList({
  options,
  onPick,
  onNone,
  busy = false,
  title = 'Or choose one of these',
  none = 'None of these today',
}: {
  options: Choice[];
  onPick: (id: string) => void;
  /** The last row. Left out when there is no card to turn down. */
  onNone?: () => void;
  /** While Bestie saves: taps wait, and the button she tapped keeps the focus (`disabled` would drop it). */
  busy?: boolean;
  title?: string;
  none?: string;
}) {
  return (
    <div role="group" aria-label={title} aria-busy={busy}>
      <p className="text-[14px] text-wb-soft">{title}</p>
      <ul className="mt-2 space-y-2">
        {options.map((o) => (
          <li key={o.id}>
            <button
              type="button"
              aria-disabled={busy}
              onClick={() => {
                if (!busy) onPick(o.id);
              }}
              className="wb-press wb-press--card min-h-11 w-full rounded-[12px] border border-wb-plum/20 bg-wb-shell px-3.5 py-3 text-left hover:border-wb-plum/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wb-plum aria-disabled:opacity-50"
            >
              <span className="flex items-baseline justify-between gap-3">
                <span className="font-wb-serif text-[17px] leading-snug text-wb-ink">{o.title}</span>
                <span className="shrink-0 text-[14px] font-medium text-wb-plum">Choose</span>
              </span>
              <span className="mt-1 block text-[14px] text-wb-soft">
                {o.why ? `${o.meta} · ${o.why}` : o.meta}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {onNone && (
        <button
          type="button"
          aria-disabled={busy}
          onClick={() => {
            if (!busy) onNone();
          }}
          className="mt-2 h-11 px-1 text-[14px] text-wb-plum underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wb-plum aria-disabled:opacity-50"
        >
          {none}
        </button>
      )}
    </div>
  );
}
