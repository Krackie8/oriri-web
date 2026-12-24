/** Her focus: the Pillars she picks at Check-in, and the words around them. */

/** The stored Pillar keys. What she reads is PILLAR_NAME. */
export type Focus = 'move' | 'meal' | 'mindset' | 'meet_up';

/** In the order they are always shown. */
export const FOCUSES: Focus[] = ['move', 'meal', 'mindset', 'meet_up'];

export const PILLAR_NAME: Record<Focus, string> = { move: 'Move', meal: 'Meal', mindset: 'Me Time', meet_up: 'Meet' };

/** The line under each tile. */
export const FOCUS_LINE: Record<Focus, string> = {
  move: 'A walk, a stretch or a class',
  meal: 'Something good to eat or drink',
  mindset: 'A podcast, a book or a massage',
  meet_up: 'Coffee with a friend, a call to family',
};

/**
 * Her picks, in the order she tapped them. Answers from before she could pick (goals, no focus) count as Move, Meal
 * and Me Time, plus Meet when she ticked Connect.
 */
export function focusOf(i: { focus?: Focus[]; goals?: string[] }): Focus[] {
  if (i.focus) return i.focus;
  if (!i.goals?.length) return [];
  return i.goals.includes('Connect') ? FOCUSES : FOCUSES.filter((f) => f !== 'meet_up');
}

/** Their names in the order they are always shown, however she tapped them. */
export const namesOf = (f: Focus[]): string[] => FOCUSES.filter((x) => f.includes(x)).map((x) => PILLAR_NAME[x]);

/** "Meal", "Move and Meal", "Move, Meal and Meet". */
export function joinNames(f: Focus[]): string {
  const names = namesOf(f);
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : (names[0] ?? '');
}

/** Whose the card for her one Pillar is: Bestie's first choice, one she chose instead, or none (it was retired during the day). */
export type Whose = 'bestie' | 'hers' | 'none';

/** The heading over her day when she picked one Pillar. */
export const pickHeading = (f: Focus, whose: Whose): string =>
  `${{ bestie: "Bestie's pick", hers: 'Your pick', none: 'Choose one' }[whose]} for ${PILLAR_NAME[f]}`;

/** The line under Bestie's pick, or null when there is nothing else to choose. */
export const moreLine = (choices: number): string | null =>
  choices > 0 ? `Bestie's pick is first. ${choices === 1 ? 'One' : 'Two'} more below if you'd rather.` : null;

/** What an empty day says when she wanted none of it. */
export const NONE_LEFT = "That's okay. Check in again if you'd like something else.";

/**
 * What a day with no cards says: the server's note when nothing ever fitted. Its other note says where her time went
 * ("Your 15 minutes went to..."), which is untrue once those cards are gone. focus.test.ts holds this to the server's words.
 */
export const emptyLine = (note: string | null | undefined): string => (note && !/^Your .+ went to /.test(note) ? note : NONE_LEFT);
