/** Today's plan as a ring: what the Day screen draws, and the one line under it. */
import type { Grade, RingState } from '../functionClient'
import type { PlanItem, PlanPillar } from './engine'
import { dayParts } from './dayParts'
import { FIRST_BREATH_ID } from './firstBreath'

/** A copy of the server's grade rules (supabase/functions/server/game.ts), for the visitor's browser-only ring. A test keeps them equal. */
export const GRADE_FULL_AT = 30
export const GRADE_BIG_AT = 90
export const gradeOf = (minutes: number): Grade => (minutes >= GRADE_BIG_AT ? 'big' : minutes >= GRADE_FULL_AT ? 'full' : 'light')

export interface RingSlice { id: string; pillar: PlanPillar; done: boolean }

const NAME: Record<Grade, string> = { light: 'Light', full: 'Full', big: 'Big' }

/**
 * A Member's `closed` and `grade` come only from `ring` (the server's). A visitor's are worked out here.
 * A visitor's minute with Bestie is a slice, but it does not close her ring alone. A day for one Pillar is a single slice.
 */
export function ringView(
  items: PlanItem[],
  done: (id: string) => boolean,
  ring: RingState | null,
  isMember: boolean,
  onePillar = false,
): { slices: RingSlice[]; doneCount: number; line: string; grade: Grade | null } {
  const slices = dayParts(items, done, onePillar, isMember && !!ring?.closed)
  const doneCount = slices.filter((s) => s.done).length
  const progress = `${doneCount} of ${slices.length} done today`

  if (isMember) {
    const grade = ring?.grade ?? null
    if (ring?.closed && grade) return { slices, doneCount, line: `${NAME[grade]} day`, grade }
    return { slices, doneCount, line: grade ? `${progress} · ${NAME[grade]} day so far` : progress, grade }
  }

  const minutes = items.filter((i) => done(i.id)).reduce((t, i) => t + i.minutes, 0)
  const closed = slices.some((s) => s.id !== FIRST_BREATH_ID) && doneCount === slices.length
  if (!closed) return { slices, doneCount, line: progress, grade: null }
  const grade = gradeOf(minutes)
  return { slices, doneCount, line: `${NAME[grade]} day · Join to keep your Full days`, grade }
}
