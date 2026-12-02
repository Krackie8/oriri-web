/** Ren's direction, 2026-12-02. Source of truth for the Wellness palette. */
export const PALETTE = {
  canvas: '#F6F1EA',
  card: '#FFFDF9',
  line: '#E7DDCF',
  tileLine: '#DCD1C2',
  ink: '#342E28',
  muted: '#6B5E52',
  label: '#7A6655',
  brown: '#6B3F26',
  selected: '#EFE6DA',
  sage: '#8B9C7A',
  sageDeep: '#5C6B52',
  mist: '#EAEFE4',
  mistInk: '#3F4B37',
} as const;

function channel(v: number): number {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

function luminance(hex: string): number {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** WCAG relative-luminance contrast ratio (1 to 21). */
export function contrast(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
