/**
 * The Bestie daily game's writer (DEC-064): settleGame runs after every Completion, undo and skip, like
 * settle() does for Levels, and ringOf reads today's ring for every plan reply. The rules live in game.ts;
 * this file only reads and writes through the BestieStore port. bestie.ts imports this file, so only type
 * imports come back the other way.
 */
import type { BestieStore, ClosedDay, Grade, StoredPlan } from './bestie.ts'
import { BADGES, GAME_LAUNCH, dubaiDay, gradeOf, hoursKeys, ladderKeys, ringClosed, rollDrop, type DropContext } from './game.ts'
import { FIRST_BREATH_SLUG } from './catalogueSeed.ts'
import { dubaiDayBounds } from './proof.ts'

/** Today's ring: closed when the active plan is done, or one of a one-Pillar day's recommendations; `grade` is the stored grade for today, or null. */
export interface RingState {
  closed: boolean
  grade: Grade | null
}
export interface BadgeView {
  key: string
  name: string
  line: string
  earnedAt: string
}
export interface GameProgress {
  ring: RingState
  newBadges: BadgeView[]
}

/**
 * Whether today is done. A day for one Pillar is, once she has done any of its recommendations (the ranked ones); the
 * others are extra. With focus, the first breath alone never closes the day she asked for.
 */
function isClosed(stored: StoredPlan | null): boolean {
  if (!stored) return false
  const { suggestions, checkIn: { focus } } = stored
  const completed = suggestions.filter((s) => s.outcome === 'completed')
  if (focus?.length === 1) return completed.some((s) => s.choice_rank !== null)
  return ringClosed(suggestions.map((s) => s.outcome)) && (!focus || completed.some((s) => s.item_slug !== FIRST_BREATH_SLUG))
}
const ringState = (stored: StoredPlan | null, days: ClosedDay[], day: string): RingState =>
  ({ closed: isClosed(stored), grade: days.find((d) => d.day === day)?.grade ?? null })

/**
 * The ring of today's plan already loaded (or none), with today's stored grade. Read-only. Every plan reply
 * carries it, so a failing read of her days leaves the grade out instead of failing the plan.
 */
export async function ringFrom(store: BestieStore, memberId: string, stored: StoredPlan | null, at: Date): Promise<RingState> {
  try {
    return ringState(stored, await store.closedDays(memberId), dubaiDay(at))
  } catch (e) {
    console.log(`bestie ring read failed for a member: ${e}`)
    return { closed: isClosed(stored), grade: null }
  }
}

/** Today's ring. Read-only. */
export async function ringOf(store: BestieStore, memberId: string, at: Date): Promise<RingState> {
  return ringFrom(store, memberId, await store.activePlan(memberId, dubaiDay(at)), at)
}

/**
 * Settles the game after a Completion (`completed`), an undo or a skip (null): rolls the Completion's one
 * surprise drop, records or raises today's grade when the ring is closed or today already closed, and
 * awards ladder and hours badges. A badge is never taken back here (the undo transaction takes back the
 * drop its Completion made). Runs after that write has committed; if it fails, the write still stands, so
 * this reports the ring and no badges instead of an error, and the next settle awards whatever is missing.
 */
export async function settleGame(
  store: BestieStore,
  memberId: string,
  at: Date,
  completed: { suggestionId: string; completionId: string; ctx: DropContext } | null,
  rand: () => number = Math.random,
): Promise<GameProgress> {
  try {
    const awards: { key: string; completionId: string | null }[] = []
    // Only a Completion that could drop uses up its Suggestion's roll: one saved without points (a second Meal at a
    // mealtime, a second reach-out in a day) or the first breath never rolls.
    if (completed && completed.ctx.earnsPoints && completed.ctx.slug !== FIRST_BREATH_SLUG) {
      const earned = new Set((await store.badges(memberId)).map((b) => b.key))
      const key = rollDrop(completed.ctx, earned, rand)
      if ((await store.recordRoll(completed.suggestionId, key, at)) && key) awards.push({ key, completionId: completed.completionId })
    }

    const day = dubaiDay(at)
    const stored = await store.activePlan(memberId, day)
    let days = await store.closedDays(memberId)
    if (isClosed(stored) || days.some((d) => d.day === day)) {
      const { from, to } = dubaiDayBounds(at)
      await store.upsertClosedDay(memberId, day, gradeOf(await store.todayMinutes(memberId, new Date(from), new Date(to))), at)
      days = await store.closedDays(memberId)
    }
    for (const key of [...ladderKeys(days), ...hoursKeys(await store.minutesSince(memberId, GAME_LAUNCH))]) awards.push({ key, completionId: null })

    const added = awards.length ? await store.awardBadges(memberId, awards, at) : []
    return { ring: ringState(stored, days, day), newBadges: badgeViews(added, at) }
  } catch (e) {
    console.log(`bestie settleGame failed for a member: ${e}`)
    let ring: RingState = { closed: false, grade: null }
    try {
      ring = await ringOf(store, memberId, at)
    } catch {
      // Her plan could not be read either: the plain ring above stands.
    }
    return { ring, newBadges: [] }
  }
}

/** The badges for keys just awarded, in the order given; a key the catalogue does not know is left out. */
export function badgeViews(keys: string[], at: Date): BadgeView[] {
  const earnedAt = at.toISOString()
  return keys.flatMap((key) => {
    const b = BADGES.find((x) => x.key === key)
    return b ? [{ key, name: b.name, line: b.line, earnedAt }] : []
  })
}
