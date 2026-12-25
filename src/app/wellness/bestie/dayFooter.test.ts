import { describe, expect, it } from 'vitest';
import { dayFooterStatus } from './dayFooter';

describe('dayFooterStatus', () => {
  it('asks for a first tick when nothing is done', () => {
    expect(dayFooterStatus(0, 4, false, true)).toBe('Tick what you did. Bestie learns from your ticks.');
    expect(dayFooterStatus(0, 4, false, false)).toBe('Tick what you did. Bestie learns from your ticks.');
  });

  it('counts the ticks when some are done', () => {
    expect(dayFooterStatus(2, 4, false, true)).toBe('2 of 4 done. Bestie learns from your ticks.');
    expect(dayFooterStatus(2, 4, false, false)).toBe('2 of 4 done. Bestie learns from your ticks.');
  });

  it('points a Member to the Wrap-up when all are done', () => {
    expect(dayFooterStatus(4, 4, false, true)).toBe('All 4 done. Wrap up your day when you’re ready.');
  });

  it('does not count a single pick', () => {
    expect(dayFooterStatus(1, 1, false, true)).toBe('Done for today. Wrap up your day when you’re ready.');
    expect(dayFooterStatus(1, 1, false, false)).toBe('Done for today. Bestie learns from your ticks.');
  });

  it('gives a visitor no Wrap-up line when all are done, since only Members wrap up', () => {
    expect(dayFooterStatus(4, 4, false, false)).toBe('All 4 done. Bestie learns from your ticks.');
  });

  it('in the Wrap-up of a one-Pillar day, whose cards stay put, says only whether she is done', () => {
    expect(dayFooterStatus(0, 1, true, true, true)).toBe('Tick what you did. Bestie learns from your ticks.');
    expect(dayFooterStatus(1, 1, true, true, true)).toBe('Done for today. Bestie learns from your ticks.');
    expect(dayFooterStatus(1, 1, false, true, true)).toBe('Done for today. Wrap up your day when you’re ready.');
  });

  it('puts what is still open first during the Wrap-up', () => {
    expect(dayFooterStatus(0, 4, true, true)).toBe('What’s still open comes first.');
    expect(dayFooterStatus(2, 4, true, true)).toBe('What’s still open comes first.');
    expect(dayFooterStatus(4, 4, true, true)).toBe('What’s still open comes first.');
  });
});
