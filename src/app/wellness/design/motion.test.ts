import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { shouldDismiss, swipeStep } from './motion';

describe('shouldDismiss', () => {
  it('closes on a long pull, however slow', () => expect(shouldDismiss(120, 2000)).toBe(true));
  it('closes on a quick flick', () => expect(shouldDismiss(40, 50)).toBe(true));
  it('stays for a short, slow pull', () => expect(shouldDismiss(60, 400)).toBe(false));
  it('stays for a tap or an upward pull', () => {
    expect(shouldDismiss(4, 1)).toBe(false);
    expect(shouldDismiss(-200, 50)).toBe(false);
  });
});

describe('swipeStep', () => {
  it('goes forward on a left swipe and back on a right swipe', () => {
    expect(swipeStep(-80, 5)).toBe(1);
    expect(swipeStep(80, 5)).toBe(-1);
  });
  it('ignores a scroll and a nudge', () => {
    expect(swipeStep(-60, 90)).toBe(0);
    expect(swipeStep(20, 0)).toBe(0);
  });
});

describe('motion rules', () => {
  const read = (p: string) => readFileSync(resolve(__dirname, p), 'utf8');
  it('the shared kit names what it animates, never "all"', () => {
    expect(read('../bestie/kit.tsx')).not.toContain('transition-all');
  });
  it('the stylesheet has a reduced-motion version', () => {
    expect(read('../../../styles/wellness.css')).toContain('.wb-press:active:not(:disabled) { scale: 1; opacity: 0.8; }');
  });
});
