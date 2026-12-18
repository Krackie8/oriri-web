import type { GameProgress } from '../functionClient';

/** Marks the one visit to the Day plan that comes straight from a Check-in, carried in the router's state. */
export const JUST_PLANNED = { justPlanned: true } as const;

/** What the Check-in hands the Day screen: a Member's `game` from her first minute (for the moments), or that a visitor did hers. */
export interface PlannedState {
  justPlanned: true;
  game?: GameProgress;
  firstBreathDone?: boolean;
}

export const justPlanned = (state: unknown): boolean =>
  typeof state === 'object' && state !== null && (state as { justPlanned?: unknown }).justPlanned === true;

export const plannedState = (state: unknown): Partial<PlannedState> => (justPlanned(state) ? (state as PlannedState) : {});

/** The same state without the first minute's `game`, so a reload or Back does not play its moments again. */
export const withoutGame = (state: unknown): unknown => {
  if (typeof state !== 'object' || state === null) return state;
  const { game: _game, ...rest } = state as Record<string, unknown>;
  return rest;
};
