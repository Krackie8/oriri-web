// bandVisible means "the closing band is in view or already scrolled past".
/** The home page's sticky "Plan my day, free" bar: shown only between the hero and the closing band. */
export const showStickyCta = ({ heroVisible, bandVisible }: { heroVisible: boolean; bandVisible: boolean }): boolean =>
  !heroVisible && !bandVisible;

const join = (...parts: string[]) => parts.join(' ');

/** The home page's sticky bar column, above the tab bar. Transparent too: only the brown pill shows. */
export const stickyPlanBarClass = (show: boolean): string =>
  join('mx-auto w-full max-w-[430px] px-4 pb-2.5', show ? 'pointer-events-auto' : 'pointer-events-none');
