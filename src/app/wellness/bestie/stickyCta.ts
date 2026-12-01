/** The home page's sticky "Plan my day, free" bar: shown only between the hero and the closing band. */
export const showStickyCta = ({ heroVisible, bandVisible }: { heroVisible: boolean; bandVisible: boolean }): boolean =>
  !heroVisible && !bandVisible;
