/**
 * The Bestie daily game's rules (DEC-064): grades, ladders, hours milestones, surprise drops and the badge
 * catalogue. Pure functions with no storage, so vitest drives them directly. bestie.ts imports this file,
 * so only type imports come back the other way.
 */
import type { ClosedDay, Grade, Outcome, Pillar } from './bestie.ts'
import { FIRST_BREATH_SLUG } from './catalogueSeed.ts'
import { dubaiDayBounds } from './proof.ts'

const DUBAI_OFFSET_MS = 4 * 3600_000 // UTC+4, no daylight saving

/** Minutes completed in a Dubai day: Full from 30, Big from 90. */
export const GRADE_FULL_AT = 30
export const GRADE_BIG_AT = 90
/** One roll per Suggestion. */
export const DROP_CHANCE = 1 / 8
/** Hours with Bestie that earn a badge. */
export const HOURS_MILESTONES = [10, 25, 50, 100, 250]
/** Completions on or after this count toward Full days and hours (no backfill). Set to the make-server deploy day (Khairul, 12-19). */
export const GAME_LAUNCH = new Date('2026-12-19T00:00:00+04:00')

export function gradeOf(minutes: number): Grade {
  return minutes >= GRADE_BIG_AT ? 'big' : minutes >= GRADE_FULL_AT ? 'full' : 'light'
}

export function gradeRank(g: Grade): 1 | 2 | 3 {
  return g === 'big' ? 3 : g === 'full' ? 2 : 1
}

/** The Dubai calendar day containing `at`, as YYYY-MM-DD. */
export function dubaiDay(at: Date): string {
  return new Date(Date.parse(dubaiDayBounds(at).from) + DUBAI_OFFSET_MS).toISOString().slice(0, 10)
}

/** Still to do: shown or accepted. Completed, skipped, swapped and replaced Suggestions are not. */
const OPEN: Outcome[] = ['shown', 'accepted']

/** A ring closes with at least one completed Suggestion and none left to do. Skipping everything never closes it. */
export function ringClosed(outcomes: Outcome[]): boolean {
  return outcomes.includes('completed') && !outcomes.some((o) => OPEN.includes(o))
}

const FULL_RUNGS = [1, 7, 30, 100]
const BIG_RUNGS = [1, 7, 30]

/** Ladder badges earned: Full days count Full and Big days, Big days count Big days only. */
export function ladderKeys(days: ClosedDay[]): string[] {
  const fullDays = days.filter((d) => gradeRank(d.grade) >= 2).length
  const bigDays = days.filter((d) => d.grade === 'big').length
  return [
    ...FULL_RUNGS.filter((n) => fullDays >= n).map((n) => `full_${n}`),
    ...BIG_RUNGS.filter((n) => bigDays >= n).map((n) => `big_${n}`),
  ]
}

/** Hours badges earned for a total of completed minutes. */
export function hoursKeys(minutes: number): string[] {
  return HOURS_MILESTONES.filter((h) => minutes >= h * 60).map((h) => `hours_${h}`)
}

export interface DropContext {
  completedAt: Date
  pillars: Pillar[]
  outdoor: boolean
  newForYou: boolean
  earnsPoints: boolean
  slug: string
}

const dubaiClock = (at: Date) => new Date(at.getTime() + DUBAI_OFFSET_MS)

/**
 * The surprise badges (12-19): each can only use what a Completion tells us (Dubai time and day, Pillars, outdoors,
 * new for her). Every Pillar has one, so any Member can find a few. Order is the order a hit picks from.
 */
export const SURPRISE_POOL: { key: string; eligible: (c: DropContext) => boolean }[] = [
  { key: 'early_bird', eligible: (c) => dubaiClock(c.completedAt).getUTCHours() < 8 },
  { key: 'golden_hour', eligible: (c) => [17, 18].includes(dubaiClock(c.completedAt).getUTCHours()) },
  { key: 'weekend_you', eligible: (c) => [0, 6].includes(dubaiClock(c.completedAt).getUTCDay()) },
  { key: 'fresh_air', eligible: (c) => c.outdoor && c.pillars.includes('move') },
  { key: 'nourished', eligible: (c) => c.pillars.includes('meal') },
  { key: 'quiet_mind', eligible: (c) => c.pillars.includes('mindset') },
  { key: 'good_company', eligible: (c) => c.pillars.includes('meet_up') },
  { key: 'new_to_you', eligible: (c) => c.newForYou },
]

/**
 * The surprise badge this Completion drops, or null. One roll: `rand()` below DROP_CHANCE hits, then an
 * eligible badge she has not earned is picked. Nothing for the first breath or a Completion without points.
 */
export function rollDrop(ctx: DropContext, earnedKeys: Set<string>, rand: () => number): string | null {
  if (!ctx.earnsPoints || ctx.slug === FIRST_BREATH_SLUG) return null
  if (!(rand() < DROP_CHANCE)) return null
  const open = SURPRISE_POOL.filter((p) => p.eligible(ctx) && !earnedKeys.has(p.key))
  if (open.length === 0) return null
  return open[Math.min(open.length - 1, Math.floor(rand() * open.length))].key
}

export interface BadgeDef {
  key: string
  name: string
  line: string
  kind: 'start' | 'ladder' | 'hours' | 'surprise'
  hidden: boolean
}

// Written 12-19 with the ux-copy and humanizer skills (Khairul: "Put them in now"); Ren may still change any of them.
// A name says what the badge is for; the line says what she did. See the vault note 2026-12-19-game-words.
export const BADGES: BadgeDef[] = [
  { key: 'hello_bestie', name: 'Hello, Bestie', line: 'Your first quiet minute with Bestie.', kind: 'start', hidden: false },
  { key: 'thats_me', name: "That's me", line: 'You put your photo on your card.', kind: 'start', hidden: false },
  { key: 'full_1', name: 'First Full day', line: 'You gave yourself 30 minutes or more.', kind: 'ladder', hidden: false },
  { key: 'full_7', name: '7 Full days', line: 'Seven days you made real time for you.', kind: 'ladder', hidden: false },
  { key: 'full_30', name: '30 Full days', line: 'Thirty days of real time for you.', kind: 'ladder', hidden: false },
  { key: 'full_100', name: '100 Full days', line: 'A hundred days you put yourself first.', kind: 'ladder', hidden: false },
  { key: 'big_1', name: 'First Big day', line: 'An hour and a half, all for you.', kind: 'ladder', hidden: false },
  { key: 'big_7', name: '7 Big days', line: 'Seven days with an hour and a half for you.', kind: 'ladder', hidden: false },
  { key: 'big_30', name: '30 Big days', line: "Thirty Big days. It's a habit now.", kind: 'ladder', hidden: false },
  { key: 'hours_10', name: '10 hours with Bestie', line: 'Ten hours, all spent on you.', kind: 'hours', hidden: true },
  { key: 'hours_25', name: '25 hours with Bestie', line: "That's more than a whole day of you.", kind: 'hours', hidden: true },
  { key: 'hours_50', name: '50 hours with Bestie', line: "That's more than two whole days of you.", kind: 'hours', hidden: true },
  { key: 'hours_100', name: '100 hours with Bestie', line: "That's more than four whole days of you.", kind: 'hours', hidden: true },
  { key: 'hours_250', name: '250 hours with Bestie', line: "That's more than ten whole days of you.", kind: 'hours', hidden: true },
  { key: 'early_bird', name: 'Early bird', line: 'You were up and at it before eight.', kind: 'surprise', hidden: true },
  { key: 'golden_hour', name: 'Golden hour', line: 'You did it as the sun went down.', kind: 'surprise', hidden: true },
  { key: 'weekend_you', name: 'Weekend well spent', line: 'You kept some of your weekend for you.', kind: 'surprise', hidden: true },
  { key: 'fresh_air', name: 'Fresh air', line: 'You took your Move outside.', kind: 'surprise', hidden: true },
  { key: 'nourished', name: 'Nourished', line: 'You gave yourself a proper meal.', kind: 'surprise', hidden: true },
  { key: 'quiet_mind', name: 'Quiet mind', line: 'You stopped, thought, and wrote it down.', kind: 'surprise', hidden: true },
  { key: 'good_company', name: 'Good company', line: 'You made time for a friend.', kind: 'surprise', hidden: true },
  { key: 'new_to_you', name: 'New to you', line: 'You tried something for the first time.', kind: 'surprise', hidden: true },
]
