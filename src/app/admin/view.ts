import type { Overview } from '../wellness/functionClient/admin'

export function greeting(hourDubai: number, firstName: string | null): string {
  const words = hourDubai < 12 ? 'Good morning' : hourDubai < 17 ? 'Good afternoon' : 'Good evening'
  return firstName ? `${words}, ${firstName}` : words
}

export function trendWord(now: number, before: number): string {
  if (now === before) return 'same as before'
  if (before === 0) return 'new'
  const pct = Math.round(((now - before) / before) * 100)
  return pct >= 0 ? `+${pct}%` : `−${Math.abs(pct)}%`
}

/** 3120 -> "3.1k"; below 1000 stays whole. */
export function short(n: number): string {
  if (n < 1000) return String(n)
  return `${parseFloat((n / 1000).toFixed(1))}k`
}

/** "3 of 8 (38%)", or a dash while nobody is in the base yet. */
export function rateWord(n: number, base: number): string {
  return base > 0 ? `${n} of ${base} (${Math.round((n / base) * 100)}%)` : '—'
}

/** 1190 minutes -> "19.8 h": hours with one decimal. */
export function hoursWord(minutes: number): string {
  return `${(minutes / 60).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} h`
}

/** "21 Dec" from a YYYY-MM-DD date. */
export function launchWord(iso: string): string {
  const [, m, d] = iso.split('-').map(Number)
  return `${d} ${MONTHS[m - 1]}`
}

export function summaryLine(o: Overview): string {
  return `${short(o.members.total)} Members · ${short(o.visits.week)} visits this week`
}

/** The Dubai hour (UTC+4) from the current time, whatever the device's time zone. */
export function dubaiHour(now: Date = new Date()): number {
  return (now.getUTCHours() + 4) % 24
}

/** What the "who am I" call came back with, tagged with the session it was asked for. */
export type MeResult =
  | { kind: 'pending' }
  | { kind: 'ok'; gen: number; isAdmin: boolean }
  | { kind: 'unauthorised'; gen: number }
  | { kind: 'failed'; gen: number }

export type AdminScreen = 'checking' | 'login' | 'home' | 'retry'

/**
 * Which screen to show. `gen` counts session changes (sign-in, sign-out); a result
 * from an older session is stale and never decides anything.
 */
export function decideScreen(hasSession: boolean | null, gen: number, me: MeResult): AdminScreen {
  if (hasSession === null) return 'checking'
  if (!hasSession) return 'login'
  if (me.kind === 'pending' || me.gen !== gen) return 'checking'
  if (me.kind === 'ok') return me.isAdmin ? 'home' : 'login'
  if (me.kind === 'unauthorised') return 'login'
  return 'retry'
}

/** Where Team's "sign in again" link leaves a note, so Team opens after sign-in. */
export const AFTER_SIGN_IN_KEY = 'oriri-admin-after'

export const MONTHS: readonly string[] = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const DUBAI_MS = 4 * 60 * 60 * 1000

/** A UTC instant shifted so its UTC fields read as Dubai wall-clock (UTC+4, no DST). */
export function dubai(d: Date): Date {
  return new Date(d.getTime() + DUBAI_MS)
}
function dubaiDay(d: Date): number {
  const x = dubai(d)
  return Math.floor(x.getTime() / 86_400_000)
}

/** "today", "yesterday" or "14 Nov" ("14 Nov 2025" in another year), by the Dubai date. */
export function dayWord(iso: string, now: Date = new Date()): string {
  const d = new Date(iso)
  const diff = dubaiDay(now) - dubaiDay(d)
  if (diff === 0) return 'today'
  if (diff === 1) return 'yesterday'
  const x = dubai(d)
  const base = `${x.getUTCDate()} ${MONTHS[x.getUTCMonth()]}`
  return x.getUTCFullYear() === dubai(now).getUTCFullYear() ? base : `${base} ${x.getUTCFullYear()}`
}

/** "09:12" in Dubai time. */
export function timeWord(iso: string): string {
  const x = dubai(new Date(iso))
  return `${String(x.getUTCHours()).padStart(2, '0')}:${String(x.getUTCMinutes()).padStart(2, '0')}`
}

/** "Last sign-in today" / "Never signed in": built from the last sign-in time, so it says so. */
export function lastSignInWord(iso: string | null, now: Date = new Date()): string {
  return iso ? `Last sign-in ${dayWord(iso, now)}` : 'Never signed in'
}

/** "Checked in 3 of the last 7 days · last today" / "No check-ins yet", for a Member row. */
export function checkInWord(lastCheckIn: string | null, daysWeek: number, now: Date = new Date()): string {
  if (!lastCheckIn) return 'No check-ins yet'
  return `Checked in ${daysWeek} of the last 7 days · last ${dayWord(lastCheckIn, now)}`
}

export function consentWord(v: boolean | null): '✓' | '✗' | 'Not asked' {
  return v === null ? 'Not asked' : v ? '✓' : '✗'
}

export const CONSENT_LABELS = {
  terms: 'Terms',
  location: 'Location',
  wellness_signals: 'Wellness',
  personalisation: 'Personalisation',
  push: 'Push',
  marketing: 'Marketing',
} as const

/** 'email' covers the sign-in link and the password alike. */
export function signsInWithWord(providers: string[]): string {
  return providers.map((p) => (p === 'email' ? 'email' : p === 'google' ? 'Google' : 'another way')).join(' and ')
}

/** What the Member page says when it can't load: a 404 means she is gone, so there is nothing to retry. */
export function memberLoadProblem(status: number | undefined): { message: string; canRetry: boolean } {
  return status === 404
    ? { message: "This Member isn't here any more.", canRetry: false }
    : { message: "Couldn't load Members.", canRetry: true }
}

export function teamProblemWord(p: 'reauth' | 'invalid' | 'self' | 'last' | 'other'): string {
  switch (p) {
    case 'reauth':
      return 'For safety, sign in again to change the team.'
    case 'invalid':
      return "That doesn't look like an email address."
    case 'self':
      return "You can't remove yourself."
    case 'last':
      return 'The team needs at least one admin.'
    default:
      return "That didn't work. Try again."
  }
}

/** "1 admin", "3 admins". */
export function countWord(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`
}

/* ── Events (#100 piece 3) ─────────────────────────────────────────────── */
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/** "Sun 29 Nov, 7:30 pm"; "Sun 29 Nov" with no time; the year is added in another year. `date` is YYYY-MM-DD. */
export function eventDayWord(date: string, startTime?: string, now: Date = new Date()): string {
  const d = new Date(`${date}T00:00:00Z`)
  const year = d.getUTCFullYear() === dubai(now).getUTCFullYear() ? '' : ` ${d.getUTCFullYear()}`
  const day = `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}${year}`
  const m = startTime ? /^(\d{2}):(\d{2})$/.exec(startTime) : null
  if (!m) return day
  const h = Number(m[1])
  return `${day}, ${h % 12 === 0 ? 12 : h % 12}:${m[2]} ${h < 12 ? 'am' : 'pm'}`
}

/** "No bookings yet", "1 booked · 2 spots". */
export function bookingsWord(bookings: number, spots: number): string {
  return bookings === 0 ? 'No bookings yet' : `${bookings} booked · ${countWord(spots, 'spot', 'spots')}`
}

/** The Events tile's line: "Nothing coming up", "3 coming up · 7 bookings". */
export function eventsTileLine(t: { comingUp: number; bookings: number; fresh?: boolean }): string {
  if (t.comingUp === 0) return 'Nothing coming up'
  return t.bookings === 0 ? `${t.comingUp} coming up` : `${t.comingUp} coming up · ${countWord(t.bookings, 'booking', 'bookings')}`
}

export function kindLabel(e: { kind: 'moment' | 'event'; type?: string; partner?: string }): string {
  if (e.kind === 'moment') return e.type === 'recap' ? 'Stepsisters recap' : 'Stepsisters'
  return e.partner?.trim() || 'Partner event'
}
