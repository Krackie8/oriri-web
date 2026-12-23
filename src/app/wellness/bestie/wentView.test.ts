import { describe, expect, it } from 'vitest';
import { nextWent, wentOf } from './wentView';

describe('wentView', () => {
  it('a new Completion after an undo starts with no answer', () => {
    const m = { c1: 'p1' };
    expect(wentOf(m, 'c1')).toBe('p1');
    expect(wentOf(m, 'c2')).toBeNull();
    expect(nextWent(wentOf(m, 'c2'), 'p1')).toBe('p1');
  });
  it('tapping the chosen chip again clears it; another chip replaces it', () => {
    expect(nextWent('p1', 'p1')).toBeNull();
    expect(nextWent('p1', 'elsewhere')).toBe('elsewhere');
  });
  it('has no answer without a Completion', () => {
    expect(wentOf({}, undefined)).toBeNull();
  });

  it('shows her saved answer after a reload, until she changes it here', () => {
    expect(wentOf({}, 'c1', 'p2')).toBe('p2');
    expect(wentOf({}, 'c1', 'elsewhere')).toBe('elsewhere');
    expect(wentOf({ c1: 'p1' }, 'c1', 'p2')).toBe('p1');
    expect(wentOf({ c1: null }, 'c1', 'p2')).toBeNull();
    expect(wentOf({}, 'c1', null)).toBeNull();
  });
});
