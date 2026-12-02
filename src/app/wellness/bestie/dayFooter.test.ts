import { describe, expect, it } from 'vitest';
import { FOOTER_SPACER_PX, dayFooterStatus } from './dayFooter';

describe('dayFooterStatus', () => {
  it('asks for a first tick when nothing is done', () => {
    expect(dayFooterStatus(0, 4, false)).toBe('Tick what you did. Bestie learns from your ticks.');
  });

  it('counts the ticks when some are done', () => {
    expect(dayFooterStatus(2, 4, false)).toBe('2 of 4 done. Bestie learns from your ticks.');
  });

  it('points to the Wrap-up when all are done', () => {
    expect(dayFooterStatus(4, 4, false)).toBe('All 4 done. Wrap up your day when you’re ready.');
  });

  it('puts what is still open first during the Wrap-up', () => {
    expect(dayFooterStatus(0, 4, true)).toBe('What’s still open comes first.');
    expect(dayFooterStatus(2, 4, true)).toBe('What’s still open comes first.');
    expect(dayFooterStatus(4, 4, true)).toBe('What’s still open comes first.');
  });
});

describe('FOOTER_SPACER_PX', () => {
  it('leaves room for the footer bar and the tab bar', () => {
    expect(FOOTER_SPACER_PX).toBeGreaterThanOrEqual(120);
  });
});
