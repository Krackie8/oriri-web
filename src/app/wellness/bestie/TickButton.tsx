/** The round tick on a card. */
import type { Ref } from 'react';
import { TickMark, cx } from './kit';

export function TickButton({
  label,
  done,
  busy,
  waiting,
  onTap,
  ringRef,
}: {
  label: string;
  done: boolean;
  /** While Bestie saves: taps wait, and the button keeps the focus (`disabled` would drop it). */
  busy: boolean;
  /** Busy with a tap on this very button. */
  waiting: boolean;
  onTap: () => void;
  /** The ring that leaves it when the tick lands. */
  ringRef?: Ref<HTMLSpanElement>;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={done}
      aria-label={label}
      aria-busy={waiting}
      aria-disabled={busy}
      onClick={() => {
        if (!busy) onTap();
      }}
      className={cx(
        "wb-press wb-press--icon relative flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full border-[1.5px] before:absolute before:-inset-[9px] before:content-[''] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wb-plum focus-visible:ring-offset-2",
        done ? 'border-wb-sage bg-wb-sage' : waiting ? 'border-wb-sage bg-wb-sage-mist' : 'border-[#8F806F] bg-wb-shell hover:border-wb-plum',
        waiting && 'wb-waiting',
      )}
    >
      <span ref={ringRef} aria-hidden className="pointer-events-none absolute -inset-[1.5px] rounded-full border-2 border-wb-sage opacity-0" />
      <TickMark on={done} className="h-[18px] w-[18px] text-wb-shell" />
    </button>
  );
}
