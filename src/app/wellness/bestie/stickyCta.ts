// bandVisible means "the closing band is in view or already scrolled past".
/** The home page's sticky "Plan my day, free" bar: shown only between the hero and the closing band. */
export const showStickyCta = ({ heroVisible, bandVisible }: { heroVisible: boolean; bandVisible: boolean }): boolean =>
  !heroVisible && !bandVisible;

const join = (...parts: string[]) => parts.join(' ');

/**
 * The site-wide sticky "Plan my day, free" wrapper. Transparent: it only positions the pill, so no
 * paper-coloured box shows around it over photos and coloured sections.
 */
export const stickyCtaClass = (hidden: boolean): string =>
  join(
    'fixed inset-x-0 bottom-0 z-30 px-4 pb-[max(env(safe-area-inset-bottom),14px)] transition-all duration-500 md:hidden',
    hidden ? 'pointer-events-none translate-y-full opacity-0' : 'translate-y-0 opacity-100',
  );

/** The home page's sticky bar column, above the tab bar. Transparent too: only the brown pill shows. */
export const stickyPlanBarClass = (show: boolean): string =>
  join('mx-auto w-full max-w-[430px] px-4 pb-2.5', show ? 'pointer-events-auto' : 'pointer-events-none');
