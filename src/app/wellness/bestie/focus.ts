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
  meet_up: 'Coffee with a friend or call a loved one',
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

/** The heading over her day when she picked one Pillar. */
export const ideasHeading = (f: Focus): string => `${PILLAR_NAME[f]} ideas for today`;

/** The line under it, for two or three cards with `left` of them unticked. Empty once she has done them all. */
export function ideasLine(f: Focus, cards: number, left: number, done: boolean): string {
  if (!done) return `${cards > 2 ? 'Do one, two or all three.' : 'Do one or both.'} Each fits your time on its own.`;
  if (!left) return '';
  return `${PILLAR_NAME[f]} done for today. ${left > 1 ? 'The others are' : 'The other is'} here if you want more.`;
}

/*
 * A visitor's plan is made in the browser and says what a Member's does: these are the server's words
 * (supabase/functions/server/focusPlan.ts), and focus.test.ts keeps them equal.
 */

/** Why a card is in her plan. */
export const FITS_TIME = 'Fits the time you have.';

/**
 * What a card still has to say about why it is there: an empty string when it would only repeat the card ("New for you" is
 * its label, and everything Bestie suggests fits her time). The last pattern is from plans made before she picked a focus.
 */
export const reasonShown = (why: string): string =>
  why.replace('New for you.', '').replace(FITS_TIME, '').replace(/Fits your \d+ minutes and your budget\./, '').replace(/\s+/g, ' ').trim();

/** What a card for home starts with when she set a budget and no place fits it and her time. */
export const NONE_NEARBY = "Nothing nearby fits your time and budget, so here's something for home.";

/** What she reads when a Pillar she picked has no card, or null when every one has. `shortest` is the least time her one Pillar needs. */
export function fitNote(focus: Focus[], covered: Focus[], minutes: number, shortest: number): string | null {
  if (covered.length === focus.length) return null;
  if (covered.length) return `${joinNames(covered)} ${covered.length > 1 ? 'fill' : 'fills'} your ${minutes} minutes. Save the rest for a longer day.`;
  if (focus.length === 1 && shortest > minutes) return `${joinNames(focus)} needs at least ${shortest} minutes. Add a little time, or pick something else.`;
  const names = namesOf(focus);
  const found = names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]} ideas that fit` : `a ${names[0]} idea that fits`;
  return `Bestie couldn't find ${found}. Try adding time, or pick something else.`;
}

/** What an empty day says when she wanted none of it. */
export const NONE_LEFT = "That's okay. Check in again if you'd like something else.";

/**
 * What a day with no cards says: the server's note when nothing ever fitted. Its other note says where her time went
 * ("Move fills your 15 minutes..."), which is untrue once those cards are gone. focus.test.ts holds this to the server's words.
 */
export const emptyLine = (note: string | null | undefined): string => (note && !note.endsWith('Save the rest for a longer day.') ? note : NONE_LEFT);
