/**
 * Flow state kept on this device: the inputs between screens, which emails used a free day,
 * and today's unlocked free day (kept in localStorage so closing the tab or the Instagram
 * browser doesn't lose it; it lasts until midnight, local time).
 */
import type { Plan, PlanInputs } from './engine';
import { focusOf } from './focus';
import { tickedIds } from './tracker';

const INPUTS = 'wb_plan_inputs';
const USED = 'wb_free_day_emails';
const UNLOCKED = 'wb_free_day_unlocked';
const CHANGED = 'wb_plan_swapped_v1';
const SKIPPED = 'wb_plan_skipped_v1';

export const DEFAULT_INPUTS: PlanInputs = { energy: 'Steady', focus: [], minutes: 60, budget: 100, area: '' };

/** Today's date on this device, YYYY-MM-DD. A free day lasts until local midnight. */
export function localDay(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Her answers as this device keeps them: `staleOn` is the day `stale` is about. */
type SavedInputs = PlanInputs & { staleOn?: string };

type Unlock = { email: string; day: string; inputs?: SavedInputs };

function readUnlock(): Unlock | null {
  try {
    const u = JSON.parse(localStorage.getItem(UNLOCKED) || 'null') as Unlock | null;
    if (u && u.email && u.day === localDay()) return u;
  } catch {
    /* private mode or old value */
  }
  return null;
}

function writeUnlock(u: Unlock) {
  try {
    localStorage.setItem(UNLOCKED, JSON.stringify(u));
  } catch {
    /* private mode: the plan still shows for this visit */
  }
}

/** What she passed on, kept for this visit only. */
export function loadSkipped(): string[] {
  try {
    return JSON.parse(sessionStorage.getItem(SKIPPED) || '[]');
  } catch {
    return [];
  }
}
export function saveSkipped(v: string[]) {
  try {
    sessionStorage.setItem(SKIPPED, JSON.stringify(v));
  } catch {
    /* private mode */
  }
}

/**
 * Her answers, once she submits the Check-in. She gets a plan made again, even for the same answers. What she swapped out or
 * ticked before now is saved with them for the day, so every reload makes this same plan, with the cards she ticks since still in it.
 */
export function saveInputs({ stale: _before, ...answers }: PlanInputs) {
  const stale = [...new Set([...loadSkipped(), ...tickedIds()])];
  const i: SavedInputs = stale.length ? { ...answers, stale, staleOn: localDay() } : answers;
  try {
    sessionStorage.setItem(INPUTS, JSON.stringify(i));
    sessionStorage.removeItem(CHANGED);
  } catch {
    /* private mode */
  }
  // Editing answers on your free day re-plans the same day; it doesn't lock it again.
  const u = readUnlock();
  if (u) writeUnlock({ ...u, inputs: i });
}

/**
 * Saved answers made whole. Ones the old app saved (goals, no focus) are read as a focus, and the goals end here. What was no
 * longer fresh counts only on the day it was saved.
 */
const complete = ({ goals, stale, staleOn, ...saved }: Partial<SavedInputs> & { goals?: string[] }): PlanInputs => ({
  ...DEFAULT_INPUTS,
  ...saved,
  focus: focusOf({ focus: saved.focus, goals }),
  ...(stale && staleOn === localDay() ? { stale } : {}),
});

export function loadInputs(): PlanInputs | null {
  try {
    const raw = sessionStorage.getItem(INPUTS);
    if (raw) return complete(JSON.parse(raw));
  } catch {
    /* fall through */
  }
  // New tab or coming back later today: pick up the answers from today's free day
  const u = readUnlock();
  return u?.inputs ? complete(u.inputs) : null;
}

/** What a visitor swapped: kept for this visit and this day, tied to the answers it was made for. */
export function loadChanged(i: PlanInputs): Plan | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(CHANGED) || 'null');
    return v && v.day === localDay() && v.inputs === JSON.stringify(i) ? v.plan : null;
  } catch {
    return null;
  }
}

export function saveChanged(i: PlanInputs, plan: Plan) {
  try {
    sessionStorage.setItem(CHANGED, JSON.stringify({ day: localDay(), inputs: JSON.stringify(i), plan }));
  } catch {
    /* private mode */
  }
}

export const normEmail = (e: string) => e.trim().toLowerCase();

export function usedEmails(): string[] {
  try {
    return JSON.parse(localStorage.getItem(USED) || '[]');
  } catch {
    return [];
  }
}

export function markEmailUsed(email: string) {
  try {
    const list = new Set(usedEmails());
    list.add(normEmail(email));
    localStorage.setItem(USED, JSON.stringify([...list]));
  } catch {
    /* private mode */
  }
}

/** The email that unlocked today's free day on this device, if any. */
export function getUnlocked(): string | null {
  const u = readUnlock();
  if (u) return u.email;
  try {
    // Older visits kept the unlock for the tab only
    return sessionStorage.getItem(UNLOCKED);
  } catch {
    return null;
  }
}
export function setUnlocked(email: string, inputs?: PlanInputs | null) {
  writeUnlock({ email: normEmail(email), day: localDay(), inputs: inputs || undefined });
}
