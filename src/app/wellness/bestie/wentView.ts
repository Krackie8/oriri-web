/** "Where did you go?" answers live per Completion, so a new tick after an undo starts with no answer. */
export type WentMap = Record<string, string | null>;

/** An answer she gave on this screen wins; otherwise the one saved on the server (so a reload shows it). */
export const wentOf = (m: WentMap, completionId: string | undefined, saved: string | null = null): string | null =>
  !completionId ? null : Object.prototype.hasOwnProperty.call(m, completionId) ? m[completionId] : saved;

/** Tapping the chosen chip again takes the answer back. */
export const nextWent = (before: string | null, choice: string): string | null => (before === choice ? null : choice);
