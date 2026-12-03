import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlanItem } from './engine';
import { dayKey, doneOn, mirrorTick, saveToday, setDone } from './tracker';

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
    saveToday(items, ['Recharge']);
    setDone('b', true);
    expect(doneOn(dayKey())).toEqual({ done: 1, total: 3 });
  });
});

describe('mirrorTick: a Member’s tick, cached on this device', () => {
  it('writes today’s log when there was none', () => {
    mirrorTick(items, ['Focus'], 'a', true);
    expect(doneOn(dayKey())).toEqual({ done: 1, total: 3 });
  });

  it('removes the tick on undo', () => {
    mirrorTick(items, ['Focus'], 'a', true);
    mirrorTick(items, ['Focus'], 'c', true);
    mirrorTick(items, ['Focus'], 'a', false);
    expect(doneOn(dayKey())).toEqual({ done: 1, total: 3 });
  });
});
