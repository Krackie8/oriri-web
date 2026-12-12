/** Small one-off moves that answer a tap. The named CSS moves live in src/styles/wellness.css ("Motion"). */
const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)';

export const reducedMotion = (): boolean => {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
};

const play = (el: Element | null | undefined, frames: Keyframe[], duration: number) => {
  if (!el || typeof el.animate !== 'function' || reducedMotion()) return;
  el.animate(frames, { duration, easing: EASE_OUT });
};

/** A heart or a face she has just chosen gives a small beat. */
export const pop = (el: Element | null | undefined) =>
  play(el, [{ transform: 'scale(0.85)' }, { transform: 'scale(1.14)', offset: 0.45 }, { transform: 'scale(1)' }], 320);

/** One soft ring leaves the circle when a pick is ticked. The element rests at opacity 0. */
export const ripple = (el: Element | null | undefined) =>
  play(el, [{ opacity: 0.7, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(1.9)' }], 520);

/** A sheet closes on a real pull down, or on a quick flick of any length over 24px. */
export const shouldDismiss = (distance: number, ms: number): boolean =>
  distance > 110 || (distance > 24 && distance / Math.max(1, ms) > 0.5);

/** A sideways swipe moves one day (left is forward). Anything short or mostly vertical is a scroll. */
export const swipeStep = (dx: number, dy: number): -1 | 0 | 1 =>
  Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.5 ? 0 : dx < 0 ? 1 : -1;
