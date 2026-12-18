/** The badge shelf on the Profile: what she has earned, and the next step on each ladder. Pure, so it is tested without a screen. */
import type { BadgeView } from '../functionClient'

/** The Full and Big day ladders, in order. A test keeps these equal to the server's catalogue. */
export const LADDER_KEYS = ['full_1', 'full_7', 'full_30', 'full_100', 'big_1', 'big_7', 'big_30']

/** The names on the locked outlines (drafts until Ren approves them; the server's names win once earned). */
export const LADDER_NAMES: Record<string, string> = {
  full_1: 'First Full day',
  full_7: '7 Full days',
  full_30: '30 Full days',
  full_100: '100 Full days',
  big_1: 'First Big day',
  big_7: '7 Big days',
  big_30: '30 Big days',
}

/**
 * Her earned badges as given (newest first), and the next unearned step of the Full and the Big ladder.
 * Only ladder keys can be locked: hours and surprise badges stay hidden until they are earned.
 */
export function badgeShelf(earned: BadgeView[], ladder: string[]): { earned: BadgeView[]; nextLocked: string[] } {
  const have = new Set(earned.map((b) => b.key))
  const nextLocked: string[] = []
  for (const prefix of ['full_', 'big_']) {
    const next = ladder.find((k) => k.startsWith(prefix) && !have.has(k))
    if (next) nextLocked.push(next)
  }
  return { earned, nextLocked }
}

/** The shelf after she earns badges on the Profile itself (That's me): the new ones first, none twice. */
export function withNewBadges(shelf: BadgeView[], fresh: BadgeView[]): BadgeView[] {
  const have = new Set(shelf.map((b) => b.key))
  const added = fresh.filter((b) => !have.has(b.key))
  return added.length ? [...added, ...shelf] : shelf
}
