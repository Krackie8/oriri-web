/** Today's plan as a ring: what the Day screen draws, and the one line under it. */
import type { Grade, RingState } from '../functionClient'
import type { PlanItem, PlanPillar } from './engine'

/** A copy of the server's grade rules (supabase/functions/server/game.ts), for the visitor's browser-only ring. A test keeps them equal. */
export const GRADE_FULL_AT = 30
export const GRADE_BIG_AT = 90
export const gradeOf = (minutes: number): Grade => (minutes >= GRADE_BIG_AT ? 'big' : minutes >= GRADE_FULL_AT ? 'full' : 'light')

export interface RingSlice { id: string; pillar: PlanPillar; done: boolean }

const NAME: Record<Grade, string> = { light: 'Light', full: 'Full', big: 'Big' }

/**
 * A Member's `closed` and `grade` come only from `ring` (the server's). A visitor's are worked out here.
 * The visitor `rest` item is never a slice and never counts.
 */
export function ringView(
  items: PlanItem[],
  done: (id: string) => boolean,
  ring: RingState | null,
  isMember: boolean,
): { slices: RingSlice[]; doneCount: number; line: string; grade: Grade | null } {
  const slices = items.filter((i) => i.id !== 'rest').map((i) => ({ id: i.id, pillar: i.pillar, done: done(i.id) }))
  const doneCount = slices.filter((s) => s.done).length
  const progress = `${doneCount} of ${slices.length} done today`

  if (isMember) {
    const grade = ring?.grade ?? null
    if (ring?.closed && grade) return { slices, doneCount, line: `${NAME[grade]} day`, grade }
    return { slices, doneCount, line: grade ? `${progress} · ${NAME[grade]} day so far` : progress, grade }
  }

  const minutes = items.filter((i) => i.id !== 'rest' && done(i.id)).reduce((t, i) => t + i.minutes, 0)
  const closed = slices.length > 0 && doneCount === slices.length
  if (!closed) return { slices, doneCount, line: progress, grade: null }
  const grade = gradeOf(minutes)
  return { slices, doneCount, line: `${NAME[grade]} day · Join to keep your Full days`, grade }
}
