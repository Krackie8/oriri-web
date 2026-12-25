import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlanItem } from './engine';
import { FIRST_BREATH_ID, withFirstBreath } from './firstBreath';
import { dayKey, doneOn, mirrorTick, saveToday, setDone, tickedIds, tickedToday, weekRecap } from './tracker';

const memoryStorage = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
};

const item = (id: string) => ({ id, pillar: 'move', title: id, minutes: 30 }) as unknown as PlanItem;
const items = [item('a'), item('b'), item('c')];

beforeEach(() => vi.stubGlobal('localStorage', memoryStorage()));
afterEach(() => vi.unstubAllGlobals());

describe('doneOn', () => {
  it('is null when the device has no log for that day', () => {
    expect(doneOn(dayKey())).toBeNull();
  });

  it('gives the ticked count and that day’s own total', () => {
    saveToday(items, ['move', 'meal']);
    setDone('b', true);
    expect(doneOn(dayKey())).toEqual({ done: 1, total: 3 });
  });
});

describe('mirrorTick: a Member’s tick, cached on this device', () => {
  it('writes today’s log when there was none', () => {
    mirrorTick(items, ['move', 'meal'], 'a', true);
    expect(doneOn(dayKey())).toEqual({ done: 1, total: 3 });
  });

  it('removes the tick on undo', () => {
    mirrorTick(items, ['move', 'meal'], 'a', true);
    mirrorTick(items, ['move', 'meal'], 'c', true);
    mirrorTick(items, ['move', 'meal'], 'a', false);
    expect(doneOn(dayKey())).toEqual({ done: 1, total: 3 });
  });
});

describe('a day for one Pillar', () => {
  const breath = { ...item('uuid-1'), slug: FIRST_BREATH_ID } as PlanItem;

  it('is done after one tick, in the Journal week too, and the log keeps every ticked card', () => {
    saveToday([...items, breath], ['move']);
    setDone('uuid-1', true);
    expect(doneOn(dayKey())).toEqual({ done: 0, total: 1 });
    mirrorTick([...items, breath], ['move'], 'c', true);
    expect(doneOn(dayKey())).toEqual({ done: 1, total: 1 });
    mirrorTick([...items, breath], ['move'], 'a', true);
    expect(doneOn(dayKey())).toEqual({ done: 1, total: 1 });
    expect(tickedIds()).toEqual(['uuid-1', 'c', 'a']);
    expect(weekRecap()).toMatchObject({ done: 3, moveMinutes: 90 });
  });

  it('never says she skipped the cards she did not need', () => {
    saveToday(items, ['move']);
    expect(weekRecap().skipped).toEqual(['a']); // Bestie's pick, on a day with nothing ticked
    setDone('b', true);
    expect(weekRecap().skipped).toEqual([]);
  });
});

describe('a tick whose card has left the plan', () => {
  it('is still known today, and shows again if the card comes back', () => {
    saveToday(items, ['move', 'meal']);
    setDone('a', true);
    expect(saveToday([items[1]], ['meal'])).toEqual([]);
    expect(tickedToday('a')).toBe(true);
    saveToday([items[2]], ['meal']);
    expect(tickedIds()).toEqual(['a']);
    expect(saveToday(items, ['move', 'meal'])).toEqual(['a']);
    setDone('a', false);
    expect(tickedIds()).toEqual([]);
  });
});

describe('the visitor first-breath tick across visits', () => {
  it('re-adds the slice on a later visit the same day, and saveToday keeps its tick', () => {
    setDone(FIRST_BREATH_ID, true); // she finished the minute on the Check-in screen
    // A later visit with no navigate state: the plan is rebuilt, the slice comes back from the log.
    const plan = withFirstBreath(items, tickedToday(FIRST_BREATH_ID));
    expect(plan.map((i) => i.id)).toContain(FIRST_BREATH_ID);
    expect(saveToday(plan, ['move', 'meal'])).toContain(FIRST_BREATH_ID);
    // and it survives another round
    expect(saveToday(withFirstBreath(items, tickedToday(FIRST_BREATH_ID)), ['move', 'meal'])).toContain(FIRST_BREATH_ID);
    expect(doneOn(dayKey())).toEqual({ done: 1, total: 4 });
  });

  it('is not added on another day', () => {
    setDone(FIRST_BREATH_ID, true);
    const tomorrow = new Date(Date.now() + 24 * 3600 * 1000);
    expect(tickedToday(FIRST_BREATH_ID, tomorrow)).toBe(false);
    expect(withFirstBreath(items, tickedToday(FIRST_BREATH_ID, tomorrow))).toBe(items);
  });
});
