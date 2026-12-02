import { describe, expect, it } from 'vitest';
import { showStickyCta, stickyCtaClass, stickyPlanBarClass } from './stickyCta';

describe('showStickyCta', () => {
  it('shows only once the hero is out of view and the closing band is not yet in view', () => {
    expect(showStickyCta({ heroVisible: false, bandVisible: false })).toBe(true);
  });
  it('hides while the hero is in view', () => {
    expect(showStickyCta({ heroVisible: true, bandVisible: false })).toBe(false);
  });
  it('hides once the closing band is in view', () => {
    expect(showStickyCta({ heroVisible: false, bandVisible: true })).toBe(false);
  });
  it('hides when both are in view', () => {
    expect(showStickyCta({ heroVisible: true, bandVisible: true })).toBe(false);
  });
});

describe('sticky button classes', () => {
  const classes = (s: string) => s.split(/\s+/).filter(Boolean);
  it.each([true, false])('the site-wide sticky wrapper has no background or gradient (hidden: %s)', (hidden) => {
    const c = classes(stickyCtaClass(hidden));
    expect(c.filter((k) => k.startsWith('bg-') || k.startsWith('from-') || k.startsWith('via-') || k.startsWith('to-'))).toEqual([]);
    expect(c).toContain('fixed');
    expect(c).not.toContain('pt-6');
  });
  it.each([true, false])('the home sticky bar has no background band or top line (show: %s)', (show) => {
    const c = classes(stickyPlanBarClass(show));
    expect(c.filter((k) => k.startsWith('bg-') || k.startsWith('from-') || k.startsWith('border'))).toEqual([]);
  });
  it('the sticky bar only takes taps while shown', () => {
    expect(stickyPlanBarClass(true)).toContain('pointer-events-auto');
    expect(stickyPlanBarClass(false)).toContain('pointer-events-none');
  });
});
