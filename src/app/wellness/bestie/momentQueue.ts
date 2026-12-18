/** The short moments after a Completion: the ring closing, a Level, a Status, a badge. Pure, so it is tested without a screen. */
import type { BadgeView, GameProgress, Grade, Progress, StatusView } from '../functionClient'
import type { Pillar } from '../functionClient/bestie'
import { PILLAR_LABEL } from '../profile/progressView'

export type Moment =
  | { kind: 'ring'; grade: Grade }
  | { kind: 'badge'; badge: BadgeView }
  | { kind: 'level'; pillar: Pillar; level: number }
  | { kind: 'status'; status: StatusView }

/** How long a card stays before the next one, unless she taps. A Status waits for her. */
export const MOMENT_MS = 1500

const GRADE_NAME: Record<Grade, string> = { light: 'Light', full: 'Full', big: 'Big' }

/**
 * What to play for one server reply, in order: the ring, Levels, Status, badges.
 * `wasClosed` is the ring she held just before this reply, so the ring plays only when it newly closes.
 */
export function momentsFrom(p: Progress | null, g: GameProgress | null, wasClosed: boolean): Moment[] {
  const out: Moment[] = []
  if (g?.ring.closed && g.ring.grade && !wasClosed) out.push({ kind: 'ring', grade: g.ring.grade })
  for (const u of p?.levelUps ?? []) out.push({ kind: 'level', pillar: u.pillar, level: u.level })
  if (p?.moment) out.push({ kind: 'status', status: p.moment })
  for (const badge of g?.newBadges ?? []) out.push({ kind: 'badge', badge })
  return out
}

/** The words on a card (a Status draws its own). */
export function momentText(m: Exclude<Moment, { kind: 'status' }>): { title: string; line: string } {
  if (m.kind === 'ring') return { title: `${GRADE_NAME[m.grade]} day`, line: 'Your ring is closed.' }
  if (m.kind === 'badge') return { title: m.badge.name, line: m.badge.line }
  return { title: `${PILLAR_LABEL[m.pillar]} is now Level ${m.level}`, line: '' }
}

/**
 * Plays a queue in order with a timer, apart from React so it can be tested with fake timers.
 * `show` gets each card in turn; a Status waits for `next()`, any other card moves on after MOMENT_MS.
 * `onEmpty` runs once, after the last card. `stop()` clears the pending timer.
 */
export function momentPlayer(queue: Moment[], show: (m: Moment) => void, onEmpty: () => void) {
  let at = -1
  let timer: ReturnType<typeof setTimeout> | undefined
  let over = false
  const stop = () => {
    over = true
    if (timer !== undefined) clearTimeout(timer)
    timer = undefined
  }
  const next = () => {
    if (over) return
    if (timer !== undefined) clearTimeout(timer)
    timer = undefined
    at += 1
    const m = queue[at]
    if (!m) {
      stop()
      onEmpty()
      return
    }
    show(m)
    if (m.kind !== 'status') timer = setTimeout(next, MOMENT_MS)
  }
  return { next, stop }
}
