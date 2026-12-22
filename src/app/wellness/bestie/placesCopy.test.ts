import { describe, expect, it } from 'vitest';
import { ELSEWHERE, HOW_BODY, HOW_LINK_LABEL, HOW_TITLE, NONE_LINE, PLACES_HEADING, SEARCH_LABEL, WENT_QUESTION, travelLine } from './placesCopy';

describe('placesCopy', () => {
  it('no Member copy names a price, Ad, paid or Ren', () => {
    const all = [PLACES_HEADING, NONE_LINE, SEARCH_LABEL, WENT_QUESTION, ELSEWHERE, HOW_TITLE, HOW_LINK_LABEL, travelLine(20), ...HOW_BODY];
    for (const s of all) {
      expect(s).not.toMatch(/AED|dirham/i);
      expect(s).not.toMatch(/\bad\b/i);
      expect(s).not.toMatch(/\bpaid\b/i);
      expect(s).not.toMatch(/\bRen\b/);
    }
    expect(HOW_BODY).toHaveLength(3);
  });
  it('words the travel line', () => {
    expect(travelLine(20)).toBe('+ about 20 min travel');
  });
});
