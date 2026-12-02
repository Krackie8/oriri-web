import { describe, expect, it } from 'vitest';
import { btnClass, selectedClass } from './kit';

describe('kit classes', () => {
  it('plum buttons are sentence case and brown', () => {
    const c = btnClass('plum', 'lg');
    expect(c).not.toContain('uppercase');
    expect(c).toContain('bg-wb-plum');
  });
  it('gold is an alias of outline', () => {
    expect(btnClass('gold', 'md')).toBe(btnClass('outline', 'md'));
  });
  it('selected state carries the inset primary ring', () => {
    expect(selectedClass).toContain('shadow-[inset_0_0_0_1px_#6B3F26]');
  });
});
