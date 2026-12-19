/**
 * Her one minute with Bestie on day one: when it is offered, the breathing it follows, and the slice it
 * adds to a visitor's plan. Words written 12-19 (vault: 2026-12-19-game-words).
 */
import type { PlanItem } from './engine';
import type { CompleteOutcome, GameProgress, Result } from '../functionClient';

export const FIRST_BREATH_SECONDS = 60;
/** This device already offered the minute to a visitor (she took it or skipped it). */
export const VISITOR_KEY = 'wb_first_breath_v1';
/** The server's catalogue slug, and the id the visitor's own slice carries. */
export const FIRST_BREATH_ID = 'firstbreath';

export const FIRST_BREATH_TITLE = 'One minute with Bestie';

/** A Member is offered it when the server says so and she did not already see it as a visitor; a visitor once. */
export const shouldOfferFirstBreath = (v: { isMember: boolean; offerFromServer?: boolean; visitorSeen: boolean }): boolean =>
  v.isMember ? v.offerFromServer === true && !v.visitorSeen : !v.visitorSeen;

const IN_MS = 4000;
const HOLD_MS = 2000;
const OUT_MS = 4000;

/** Four seconds in, two held, four out, then round again; `secondsLeft` counts down from a minute. */
export function breathPhase(elapsedMs: number): { phase: 'in' | 'hold' | 'out'; secondsLeft: number } {
  const at = Math.max(0, elapsedMs) % (IN_MS + HOLD_MS + OUT_MS);
  const phase = at < IN_MS ? 'in' : at < IN_MS + HOLD_MS ? 'hold' : 'out';
  return { phase, secondsLeft: Math.max(0, Math.ceil((FIRST_BREATH_SECONDS * 1000 - Math.max(0, elapsedMs)) / 1000)) };
}

/** A visitor's plan with her minute as a slice. Its 0 minutes keep it out of the grade; it is added only once. */
export function withFirstBreath(items: PlanItem[], doneToday: boolean): PlanItem[] {
  if (!doneToday || items.some((i) => i.id === FIRST_BREATH_ID)) return items;
  return [
    ...items,
    {
      id: FIRST_BREATH_ID,
      pillar: 'mindset',
      label: FIRST_BREATH_TITLE,
      title: FIRST_BREATH_TITLE,
      venue: 'Wherever you are',
      reason: 'One slow minute to start your day.',
      cost: 0,
      priceLabel: 'Free',
      minutes: 0,
      links: [],
    },
  ];
}

/** Whether this device offered it to a visitor already. Private mode reads as not yet. */
export function visitorSeen(): boolean {
  try {
    return localStorage.getItem(VISITOR_KEY) !== null;
  } catch {
    return false;
  }
}

export function markVisitorSeen(): void {
  try {
    localStorage.setItem(VISITOR_KEY, '1');
  } catch {
    /* private mode */
  }
}

/** The longest she is held on a fast clock before her plan shows anyway. */
const MAX_WAIT_MS = 5000;

/**
 * Tells Bestie her minute is up and returns the `game` moments to show. If her clock ran ahead (`tooSoon`), it waits
 * until `readyAt` and asks once more. Anything else just lets her carry on: she is never kept from her plan.
 */
export async function finishFirstBreath(
  done: () => Promise<Result<CompleteOutcome>>,
  now: () => number = Date.now,
  wait: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
): Promise<GameProgress | undefined> {
  try {
    let r = await done();
    if (r.ok && r.data.outcome === 'refused' && r.data.reason === 'tooSoon' && r.data.readyAt) {
      await wait(Math.min(MAX_WAIT_MS, Math.max(0, new Date(r.data.readyAt).getTime() - now()) + 250));
      r = await done();
    }
    return r.ok && r.data.outcome === 'planned' ? r.data.game : undefined;
  } catch {
    return undefined;
  }
}

/**
 * A Member finished her minute after checking in: the Check-in form stays busy from before the server call
 * until she is taken to her day, so a second "Curate my day" cannot replace the plan and lose the arrival game.
 * finishFirstBreath never throws, so she always moves on.
 */
export async function finishMemberBreath(
  setBusy: (on: boolean) => void,
  done: () => Promise<Result<CompleteOutcome>>,
  go: (game: GameProgress | undefined) => void,
): Promise<void> {
  setBusy(true);
  go(await finishFirstBreath(done));
}
