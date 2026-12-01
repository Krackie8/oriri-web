import { describe, expect, it } from 'vitest';
import { showStickyCta } from './stickyCta';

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
