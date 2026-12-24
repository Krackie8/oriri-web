/** The four-step Check-in: pure rules for each step (what it needs, what the footer says, where Back goes). */
import { describeTime, type Energy, type PlanInputs } from './engine';
import { joinNames, namesOf, type Focus } from './focus';
import { money } from './config';

export type CheckinStep = 0 | 1 | 2 | 3;

/**
 * The answers while she is still checking in. Nothing is picked for her: energy stays unset and
 * budget stays null until she chooses one. Submitting needs every step complete, which makes it a PlanInputs.
 */
export type Draft = Omit<PlanInputs, 'budget' | 'energy'> & { energy?: Energy; budget: number | null };

export const SOMEWHERE_ELSE = 'Somewhere else';

export const ENERGY_SUB: Record<Energy, string> = {
  Low: 'Slow and restorative',
  Steady: 'Balanced, an easy pace',
  High: 'Ready to build and push',
};

/** The line under each time tile, keyed by its minutes (TIME_CHIPS). */
export const TIME_SUB: Record<number, string> = {
  15: 'A pick-me-up',
  30: 'A quick reset',
  60: 'A little room',
  120: 'A proper window',
  240: 'Room to linger',
};

export const STEP_TITLE: Record<CheckinStep, { title: string; sub: string }> = {
  0: { title: 'How’s your energy?', sub: 'This sets the tone of your plan.' },
  1: { title: 'What would you like to focus on today?', sub: 'Pick one for a few choices, or more for one of each.' },
  2: { title: 'How much time do you have?', sub: 'Bestie fits your picks inside it. Do them in any order.' },
  3: { title: 'Budget and area', sub: 'Where will you be today?' },
};

const NEED: Record<CheckinStep, string> = {
  0: 'Pick your energy to begin.',
  1: 'Pick at least one.',
  2: 'Choose how long you have.',
  3: 'Pick a budget and an area.',
};

export function canContinue(step: CheckinStep, v: Draft): boolean {
  if (step === 0) return !!v.energy;
  if (step === 1) return v.focus.length > 0;
  if (step === 2) return v.minutes > 0;
  return v.budget !== null && !!v.area;
}

/** The footer line: what is missing on this step, or the answers so far once it is complete. */
export function statusLine(step: CheckinStep, v: Draft): string {
  if (!canContinue(step, v)) return NEED[step];
  const parts = [`${v.energy} energy`];
  if (step >= 1) parts.push(namesOf(v.focus).join(', '));
  if (step >= 2) parts.push(describeTime(v.minutes));
  if (step >= 3) parts.push(money(v.budget ?? 0), v.area);
  return parts.join(' · ');
}

/** The note under the time tiles, once she has picked one. */
export const timeNote = (minutes: number, focus: Focus[]): string =>
  minutes < 30
    ? `Bestie finds something that fits ${describeTime(minutes)}.`
    : focus.length === 1
      ? `Bestie finds a ${joinNames(focus)} pick that fits ${describeTime(minutes)}.`
      : `Bestie fits your ${joinNames(focus)} picks into ${describeTime(minutes)}.`;

/** Back on the first step leaves (null on a tab root, where there is no Back) the Check-in (to her day when she is checking in again); later steps go back one. */
export function backTarget(step: CheckinStep, again: boolean, tabRoot = false): 'prev' | '/' | '/plan/day' | null {
  if (step > 0) return 'prev';
  if (tabRoot && !again) return null; // the Bestie tab's first step is a tab root: nowhere to go back to
  return again ? '/plan/day' : '/';
}

/** The typed budget: digits only, at most five. An empty box means no budget yet. */
export function parseBudget(raw: string): number | null {
  const digits = raw.replace(/\D/g, '').slice(0, 5);
  return digits === '' ? null : Number(digits);
}

/** Areas whose name contains the search. "Somewhere else" and the chosen area always stay in the list. */
export function filterAreas(q: string, areas: readonly string[], selected?: string | null): string[] {
  const needle = q.trim().toLowerCase();
  return areas.filter((a) => a === SOMEWHERE_ELSE || a === selected || a.toLowerCase().includes(needle));
}

/** The "No areas match" line: a search where no area other than Somewhere else matches. */
export function noAreaMatch(q: string, areas: readonly string[]): boolean {
  const needle = q.trim().toLowerCase();
  return needle !== '' && !areas.some((a) => a !== SOMEWHERE_ELSE && a.toLowerCase().includes(needle));
}

/** The small label above each step's heading. The first one is today's date in Dubai. */
export function checkinEyebrow(step: CheckinStep, now = new Date()): string {
  if (step === 1) return 'Your focus';
  if (step === 2) return 'Your time';
  if (step === 3) return 'Last step';
  const date = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Dubai' }).format(now);
  return `${date} · Check-in`;
}
