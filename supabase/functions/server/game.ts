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

export const SURPRISE_POOL: { key: string; eligible: (c: DropContext) => boolean }[] = [
  { key: 'early_bird', eligible: (c) => new Date(c.completedAt.getTime() + DUBAI_OFFSET_MS).getUTCHours() < 8 },
  { key: 'outside_today', eligible: (c) => c.outdoor && c.pillars.includes('move') },
  { key: 'hidden_gem', eligible: (c) => c.newForYou },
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

// Names and lines are drafts until Ren approves them (release gate, Task 12).
export const BADGES: BadgeDef[] = [
  { key: 'hello_bestie', name: 'Hello, Bestie', line: 'You took your first breath together.', kind: 'start', hidden: false }, // draft: Ren to approve
  { key: 'thats_me', name: "That's me", line: 'You chose a picture to be you.', kind: 'start', hidden: false }, // draft: Ren to approve
  { key: 'full_1', name: 'First Full day', line: 'A day of 30 minutes or more.', kind: 'ladder', hidden: false }, // draft: Ren to approve
  { key: 'full_7', name: '7 Full days', line: 'Seven Full days and counting.', kind: 'ladder', hidden: false }, // draft: Ren to approve
  { key: 'full_30', name: '30 Full days', line: 'Thirty Full days of showing up.', kind: 'ladder', hidden: false }, // draft: Ren to approve
  { key: 'full_100', name: '100 Full days', line: 'One hundred Full days. Remarkable.', kind: 'ladder', hidden: false }, // draft: Ren to approve
  { key: 'big_1', name: 'First Big day', line: 'A day of 90 minutes or more.', kind: 'ladder', hidden: false }, // draft: Ren to approve
  { key: 'big_7', name: '7 Big days', line: 'Seven Big days.', kind: 'ladder', hidden: false }, // draft: Ren to approve
  { key: 'big_30', name: '30 Big days', line: 'Thirty Big days. Wow.', kind: 'ladder', hidden: false }, // draft: Ren to approve
  { key: 'hours_10', name: '10 hours with Bestie', line: 'Ten hours of looking after you.', kind: 'hours', hidden: true }, // draft: Ren to approve
  { key: 'hours_25', name: '25 hours with Bestie', line: 'Twenty-five hours of looking after you.', kind: 'hours', hidden: true }, // draft: Ren to approve
  { key: 'hours_50', name: '50 hours with Bestie', line: 'Fifty hours of looking after you.', kind: 'hours', hidden: true }, // draft: Ren to approve
  { key: 'hours_100', name: '100 hours with Bestie', line: 'One hundred hours of looking after you.', kind: 'hours', hidden: true }, // draft: Ren to approve
  { key: 'hours_250', name: '250 hours with Bestie', line: 'Two hundred and fifty hours of looking after you.', kind: 'hours', hidden: true }, // draft: Ren to approve
  { key: 'early_bird', name: 'Early bird', line: 'You started before eight.', kind: 'surprise', hidden: true }, // draft: Ren to approve
  { key: 'outside_today', name: 'Outside today', line: 'You took your Move outdoors.', kind: 'surprise', hidden: true }, // draft: Ren to approve
  { key: 'hidden_gem', name: 'Hidden gem', line: 'You tried something new for you.', kind: 'surprise', hidden: true }, // draft: Ren to approve
]
