/** What her day counts, for the ring, the date card, the footer, the Wrap-up, the marketing question and the Journal week. */
import type { Plan } from './engine';
import { FIRST_BREATH_ID } from './firstBreath';

/** Her minute with Bestie, which is never one of her picks. A Member's carries it as its slug, a visitor's as its id. */
export const isBreath = (i: { id: string; slug?: string }) => (i.slug ?? i.id) === FIRST_BREATH_ID;

/**
 * The parts of her day, each done or not: one for every card. A day for one Pillar has a single part, which any of its cards
 * finishes; her minute with Bestie neither finishes it nor counts beside it. `closed` is a Member's ring from the server, which
 * still knows of a card she ticked that was retired since.
 */
export function dayParts<P>(items: { id: string; slug?: string; pillar: P }[], done: (id: string) => boolean, onePillar: boolean, closed = false): { id: string; pillar: P; done: boolean }[] {
  const cards = onePillar ? items.filter((i) => !isBreath(i)) : [];
  if (cards.length) return [{ id: 'day', pillar: cards[0].pillar, done: closed || cards.some((i) => done(i.id)) }];
  return items.map((i) => ({ id: i.id, pillar: i.pillar, done: done(i.id) }));
}

/**
 * The minutes of her day "in total", or null to leave them out. She need not do every card for one Pillar, so that day has no
 * total until she ticks one; then it is the minutes she has done, without travel, as the ring's grade counts them.
 */
export function minutesInTotal(plan: Pick<Plan, 'items' | 'minutes'>, done: (id: string) => boolean, onePillar: boolean): number | null {
  if (!onePillar || plan.items.every(isBreath)) return plan.minutes;
  const ticked = plan.items.filter((i) => done(i.id));
  return ticked.every(isBreath) ? null : ticked.reduce((t, i) => t + i.minutes, 0);
}
