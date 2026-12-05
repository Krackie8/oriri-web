/**
 * The words on the Catalogue review screen. Pure; Dubai time is UTC+4 as in view.ts.
 * No ids or technical words in any string.
 */
import type { Decision, RejectReason, ReviewRun, PlaceCard } from '../wellness/functionClient/admin'
import { MONTHS, countWord, dubai, timeWord } from './view'

export const REJECT_CHIPS: { reason: RejectReason; label: string }[] = [
  { reason: 'not_women_friendly', label: 'Not women-friendly' },
  { reason: 'doesnt_feel_right', label: "Doesn't feel right" },
  { reason: 'too_far', label: 'Too far' },
  { reason: 'wrong_price', label: 'Wrong price' },
  { reason: 'closed', label: 'Closed' },
  { reason: 'duplicate', label: 'Already listed' },
  { reason: 'not_a_fit', label: 'Not a fit' },
  { reason: 'other', label: 'Other' },
]

const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const NOT_RECORDED = 'not recorded'

/** "28 Nov", by the Dubai date of an ISO instant. */
function dayMonth(iso: string): string {
  const x = dubai(new Date(iso))
  return `${x.getUTCDate()} ${MONTHS[x.getUTCMonth()]}`
}

/** "1 Dec" from a plain date ("2026-12-01") or an ISO instant, read as written. */
function plainDayMonth(date: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(date)
  return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]}` : date
}

const weekdayOf = (iso: string): string => WEEKDAY_NAMES[dubai(new Date(iso)).getUTCDay()]

export function toReviewLine(total: number): string {
  return total === 0 ? 'Nothing to review' : `${total} to review`
}

export function foundLine(runs: Pick<ReviewRun, 'startedAt'>[]): string | null {
  if (runs.length === 0) return null
  if (runs.length === 1) return `Found by ${weekdayOf(runs[0].startedAt)}'s sweep, ${dayMonth(runs[0].startedAt)}`
  return `Found by the last ${runs.length} sweeps`
}

const rec = (v: unknown): Record<string, unknown> =>
  (v && typeof v === 'object' && !Array.isArray(v) ? v : {}) as Record<string, unknown>

type Time = { day: number; hour: number; minute: number }
function timeOf(v: unknown): Time | null {
  const t = rec(v)
  return Number.isInteger(t.day) && Number.isInteger(t.hour) && Number.isInteger(t.minute) ? (t as unknown as Time) : null
}
const clock = (t: Time): string => `${t.hour}:${String(t.minute).padStart(2, '0')}`
const isMidnight = (t: Time): boolean => t.hour === 0 && t.minute === 0
/** A closing time: midnight when it closes at 0:00 on another day. */
const closeWord = (open: Time, close: Time): string => (isMidnight(close) && close.day !== open.day ? 'midnight' : clock(close))

/** Today's opening hours from Google's regularOpeningHours, read as stored. Today is the Dubai day of `now`. */
export function todayHours(openingHours: unknown, now: Date): string {
  const periods = rec(openingHours).periods
  if (!Array.isArray(periods) || periods.length === 0) return 'Hours not found'
  const parsed: { open: Time; close: Time | null }[] = []
  for (const p of periods) {
    const open = timeOf(rec(p).open)
    if (!open) return 'Hours not found'
    const closeRaw = rec(p).close
    const hasClose = closeRaw !== undefined && closeRaw !== null
    const close = hasClose ? timeOf(closeRaw) : null
    if (hasClose && !close) return 'Hours not found'
    parsed.push({ open, close })
  }
  if (parsed.some((p) => p.close === null)) return 'Open 24 hours'
  const today = dubai(now).getUTCDay()
  const spans = parsed.filter((p) => p.open.day === today).map((p) => `${clock(p.open)}–${closeWord(p.open, p.close as Time)}`)
  if (spans.length === 0) {
    // Opened yesterday and still open after midnight: the only period touching today.
    const spill = parsed.find((p) => p.open.day === (today + 6) % 7 && (p.close as Time).day === today && !isMidnight(p.close as Time))
    return spill ? `Open today until ${clock(spill.close as Time)}` : 'Closed today'
  }
  return `Open today ${spans.join(', ')}`
}

/** The week's lines Google wrote ("Monday: 9 AM–5 PM"), or null when there are none. */
export function weekHours(openingHours: unknown): string[] | null {
  const d = rec(openingHours).weekdayDescriptions
  return Array.isArray(d) && d.length > 0 && d.every((x) => typeof x === 'string') ? (d as string[]) : null
}

export function priceLine(a: { priceMinAed: number; priceMaxAed: number; durationMin: number | null }): string {
  const price = a.priceMinAed === a.priceMaxAed ? `${a.priceMinAed}` : `${a.priceMinAed}–${a.priceMaxAed}`
  return `AED ${price} per person${a.durationMin === null ? '' : ` · ${a.durationMin} min`}`
}

export function distanceLine(nearest: Pick<NonNullable<PlaceCard['nearest']>, 'short' | 'km'> | null): string {
  return nearest ? `${nearest.km.toFixed(1)} km from the ${nearest.short} centre` : 'Position not found'
}

/** The approve button: "Approve 2", "Approve 2 with changes", "Reject" at none, "Approve" on a single-activity card. */
export function approveLabel(n: number, edited: boolean, single = false): string {
  if (n === 0) return 'Reject'
  const changes = edited ? ' with changes' : ''
  return single ? `Approve${changes}` : `Approve ${n}${changes}`
}

export function doneMessage(name: string, decision: Decision | 'released' | 'removed', n: number, reasonLabel?: string): string {
  switch (decision) {
    case 'approved': return n > 0 ? `${name} approved, ${countWord(n, 'activity', 'activities')}` : `${name} approved`
    case 'edited_approved': return `${name} approved with changes`
    case 'rejected': return reasonLabel ? `${name} rejected: ${reasonLabel}` : `${name} rejected`
    case 'released': return `${name} released`
    case 'removed': return `${name} removed`
  }
}

/** The five lines of a run's counts; a value that isn't a number reads "not recorded". */
export function runLines(counts: unknown): { label: string; value: number | string }[] {
  const c = rec(counts)
  const v = (k: string): number | string => (Number.isInteger(c[k]) && (c[k] as number) >= 0 ? (c[k] as number) : NOT_RECORDED)
  return [
    { label: 'New finds', value: v('found') },
    { label: 'Your places updated', value: v('changed') },
    { label: 'Marked closed', value: v('closed') },
    { label: 'Content held', value: v('held') },
    { label: "Couldn't read", value: v('failed') },
  ]
}

/** "3 went in without review" when the run put any finds in by the trusted lane, else null. */
export function trustedLine(counts: unknown): string | null {
  const n = rec(counts).trusted
  return Number.isInteger(n) && (n as number) > 0 ? `${n} went in without review` : null
}

/** The one list of sweep source keys, each with the plain site name Ren knows. The order here is the order shown. */
export const SOURCE_NAMES: Record<string, string> = {
  timeout: 'Time Out Dubai',
  squaremeal: 'SquareMeal',
  michelin: 'Michelin Guide',
  fresha: 'Fresha',
  bookbeauty: 'BookBeauty',
  privilee: 'Privilee',
  bookretreats: 'BookRetreats',
  wellbeingvoice: 'The Wellbeing Voice',
  beutics: 'Beutics',
  mindbody: 'Mindbody',
  bodify: 'Bodify',
  reshape: 'Reshape',
  getfit: 'GetFit DXB',
  platinumlist: 'Platinumlist',
  visitdubai: 'Visit Dubai',
  happening: 'Happening.ae',
  dubainight: 'Dubai Night',
  zomato: 'Zomato',
  spoonacular: 'Spoonacular',
  podcastindex: 'Podcast Index',
  youtube: 'YouTube',
  overture: 'Overture',
  ren: "Ren's links",
  member: 'Member suggestions',
}

/** "Couldn't read: Fresha, Mindbody", or null when no source failed. Skipped is not a failure; an unknown key shows as given. */
export function failedSourcesLine(sources: unknown): string | null {
  const s = rec(sources)
  const failed = Object.keys(s).filter((k) => s[k] === 'failed')
  if (failed.length === 0) return null
  const known = Object.keys(SOURCE_NAMES).filter((k) => failed.includes(k)).map((k) => SOURCE_NAMES[k])
  const unknown = failed.filter((k) => !Object.prototype.hasOwnProperty.call(SOURCE_NAMES, k))
  return `Couldn't read: ${[...known, ...unknown].join(', ')}`
}

/** A failed run says why: it stopped on an error (or was closed for not finishing), or it finished but read no source. */
export function runHeading(run: { status: string; finishedAt: string | null; undoneAt: string | null; stoppedByError?: boolean }): string {
  if (run.status === 'running') return 'Still running'
  if (run.undoneAt) return `You undid this run on ${dayMonth(run.undoneAt)}`
  if (run.status === 'failed') return run.stoppedByError === false ? "This run couldn't read any source" : 'This run stopped before it finished'
  if (run.status === 'undone') return 'You undid this run'
  return run.finishedAt ? `Finished ${timeWord(run.finishedAt)}` : 'Finished'
}

/** A finished run can be undone, and so can a failed one: its finds and content may already be in. */
export function canUndoRun(run: { status: string; undoneAt: string | null }): boolean {
  return (run.status === 'done' || run.status === 'failed') && !run.undoneAt
}

export function undoRunConfirm(run: { startedAt: string; waitingNow: number; changesNow: number }): string {
  const finds = run.waitingNow === 1 ? '1 waiting find will be' : `${run.waitingNow} waiting finds will be`
  return `Undo ${weekdayOf(run.startedAt)}'s run? ${finds} rejected and ${countWord(run.changesNow, 'update', 'updates')} put back.`
}

export function pausedLine(until: string): string {
  return `Photos and reviews are paused until ${plainDayMonth(until)}, to keep Google free.`
}

/** Said in the photo strip's place when Google has no photos for a place. */
export const NO_PHOTOS_LINE = 'No photos on Google yet'
/** Said under "How it feels" when Google has no reviews for a place. */
export const NO_REVIEWS_LINE = 'No reviews on Google yet'

export function photosPausedLine(until: string): string {
  return `Photos are paused until ${plainDayMonth(until)}, to keep Google free.`
}

export function undoRunResult(r: { result?: string; rejected: number; restored: number; skipped: unknown[] }): string {
  if (r.result === 'alreadyUndone') return 'This run was already undone.'
  const base = `Run undone. ${countWord(r.rejected, 'find', 'finds')} rejected, ${countWord(r.restored, 'update', 'updates')} put back.`
  if (r.skipped.length === 0) return base
  return r.skipped.length === 1
    ? `${base} 1 update was left because it's changed since.`
    : `${base} ${r.skipped.length} updates were left because they've changed since.`
}

/* ── List rows and card captions (Task 6) ── */
const joinDots = (parts: (string | null | undefined)[]): string => parts.filter((p): p is string => !!p).join(' · ')

/** "JLT · Reformer, Mat Pilates · 2.1 km": stored data only. */
export function placeRowLine(p: { short: string | null; areaText: string | null; activities: string[]; km: number | null }): string {
  return joinDots([p.short ?? p.areaText, p.activities.length ? p.activities.join(', ') : null, p.km === null ? null : `${p.km.toFixed(1)} km`])
}

export function activityRowLine(a: { placeName: string; priceMinAed: number; priceMaxAed: number; durationMin: number | null }): string {
  return joinDots([a.placeName, priceLine(a)])
}

export function untilLine(endsOn: string): string {
  return `until ${plainDayMonth(endsOn)}`
}

export function eventRowLine(e: { timeNote: string | null; endsOn: string | null; placeName: string | null }): string {
  return joinDots([e.timeNote, e.endsOn ? untilLine(e.endsOn) : null, e.placeName])
}

export function contentRowLine(c: { kind: string; heldBecause: string | null }): string {
  return joinDots([c.kind, c.heldBecause])
}

export type GroupKey = 'places' | 'activities' | 'events' | 'content'
const GROUP_NOUNS: Record<GroupKey, [string, string]> = {
  places: ['place', 'places'], activities: ['activity', 'activities'], events: ['event', 'events'], content: ['held', 'held'],
}
/** "1 of 6 places", counted within the group she is in. */
export function positionLine(index: number, count: number, group: GroupKey): string {
  const [one, many] = GROUP_NOUNS[group]
  return `${index + 1} of ${count} ${count === 1 ? one : many}`
}

export function groupHeading(label: string, n: number): string {
  return `${label} · ${n}`
}

/** "Saturday 28 Nov", by the Dubai day a run started. */
export function runDay(startedAt: string): string {
  return `${weekdayOf(startedAt)} ${dayMonth(startedAt)}`
}

/** The day a monthly Google cap resets (UTC month), as "2026-12-01". */
export function nextMonthStart(now: Date): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toISOString().slice(0, 10)
}
