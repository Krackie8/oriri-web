/**
 * The one bottom sheet for the Wellness site. It slides up, closes by its button, the backdrop, Escape or a pull
 * down, keeps Tab inside while it is open, and gives focus back when it goes. `children` gets `close`, which plays
 * the exit and then calls `onClose`.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { shouldDismiss } from '../design/motion';
import { cx } from './kit';

const EXIT_MS = 200;
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])';

export function Sheet({
  onClose,
  label,
  labelledBy,
  className,
  children,
}: {
  onClose: () => void;
  label?: string;
  labelledBy?: string;
  className?: string;
  children: (close: () => void) => React.ReactNode;
}) {
  const [closing, setClosing] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  // Read while rendering, before a field inside the sheet takes the focus.
  const [cameFrom] = useState(() => document.activeElement as HTMLElement | null);
  // onClose changes on every render of the parent: keep the latest in a ref.
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const close = useCallback(() => setClosing(true), []);

  useEffect(() => {
    if (!closing) return;
    const t = setTimeout(() => closeRef.current(), EXIT_MS);
    return () => clearTimeout(t);
  }, [closing]);

  useEffect(() => {
    const el = panel.current;
    if (el && !el.contains(document.activeElement)) el.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return close();
      if (e.key !== 'Tab' || !el) return;
      const stops = [...el.querySelectorAll<HTMLElement>(FOCUSABLE)];
      const first = stops[0];
      const last = stops.at(-1);
      if (!first || !last) return e.preventDefault();
      const at = document.activeElement;
      if (e.shiftKey ? at === first || at === el : at === last) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      } else if (!el.contains(at)) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    // The page scrolls on <body>: hold it still behind the sheet.
    const { body } = document;
    const before = body.style.overflowY;
    body.style.overflowY = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      body.style.overflowY = before;
      cameFrom?.focus?.({ preventScroll: true });
    };
  }, [close, cameFrom]);

  // Pull down on the handle to close. Moved straight on the element, so it follows the thumb.
  const drag = useRef<{ id: number; y: number; at: number } | null>(null);
  const pull = (e: React.PointerEvent) => Math.max(0, e.clientY - (drag.current?.y ?? e.clientY));
  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (drag.current || closing) return;
    drag.current = { id: e.pointerId, y: e.clientY, at: performance.now() };
    e.currentTarget.setPointerCapture(e.pointerId);
    if (panel.current) panel.current.style.transition = 'none';
  };
  const onMove = (e: React.PointerEvent) => {
    if (drag.current?.id === e.pointerId && panel.current) panel.current.style.translate = `0 ${pull(e)}px`;
  };
  const onUp = (e: React.PointerEvent) => {
    if (drag.current?.id !== e.pointerId) return;
    const gone = e.type === 'pointerup' && shouldDismiss(pull(e), performance.now() - drag.current.at);
    drag.current = null;
    if (panel.current) {
      panel.current.style.transition = '';
      panel.current.style.translate = '';
    }
    if (gone) close();
  };

  return createPortal(
    <div className="wb-root wb-sheet fixed inset-0 z-[70] flex items-end justify-center text-wb-ink" data-closing={closing}>
      <div aria-hidden className="wb-sheet__backdrop absolute inset-0" onClick={close} />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        aria-labelledby={labelledBy}
        tabIndex={-1}
        className={cx('wb-sheet__panel relative max-h-[92dvh] w-full max-w-[430px] overflow-y-auto rounded-t-[24px] bg-wb-shell px-6 pb-[max(env(safe-area-inset-bottom),24px)] outline-none', className)}
      >
        <div
          aria-hidden
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          className="-mx-6 flex h-8 cursor-grab touch-none items-center justify-center active:cursor-grabbing"
        >
          <span className="h-1 w-10 rounded-full bg-wb-tile" />
        </div>
        {children(close)}
      </div>
    </div>,
    document.body,
  );
}
