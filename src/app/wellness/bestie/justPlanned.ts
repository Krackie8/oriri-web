/** Marks the one visit to the Day plan that comes straight from a Check-in, carried in the router's state. */
export const JUST_PLANNED = { justPlanned: true } as const;

export const justPlanned = (state: unknown): boolean =>
  typeof state === 'object' && state !== null && (state as { justPlanned?: unknown }).justPlanned === true;
