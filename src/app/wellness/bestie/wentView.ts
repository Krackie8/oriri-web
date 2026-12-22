/** "Where did you go?" answers live per Completion, so a new tick after an undo starts with no answer. */
export type WentMap = Record<string, string | null>;

export const wentOf = (m: WentMap, completionId: string | undefined): string | null => (completionId ? (m[completionId] ?? null) : null);

/** Tapping the chosen chip again takes the answer back. */
export const nextWent = (before: string | null, choice: string): string | null => (before === choice ? null : choice);
