/**
 * The morning nudge (DEC-038), run at 07:30 Dubai.
 * - Who: Members whose latest `push` Consent is a yes, with at least one browser saved, who haven't checked in
 *   today and weren't sent anything today (NUDGE_CANDIDATES_SQL decides those; see nudgeQuery.ts).
 * - What: 1 to 6 days since her last Check-in gets the day's general line ("Your day is ready"). Day 7 gets
 *   one "Bestie misses you". After that, nothing until she checks in again.
 * - Each Member is claimed once per Dubai day before anything is sent, so a second run that day sends nothing.
 * - A browser the push service calls gone (404/410) is removed; another failure is counted on it.
 * Pure, so vitest drives it; index.tsx wires Postgres and web-push.
 */
import { pickLine, type DailyLine } from '../server/morning.ts'

export type NudgeKind = 'daily' | 'miss_you'
export type SendResult = 'ok' | 'gone' | 'failed'

export interface Candidate {
  subscriptionId: string
  memberId: string
  endpoint: string
  p256dh: string
  auth: string
  /** The Dubai day of her latest Check-in, or null if she never checked in. */
  lastCheckInDay: string | null
}

export interface Message {
  title: string
  body: string
  url: string
}

export interface NudgeDeps {
  candidates(today: string): Promise<Candidate[]>
  lines(): Promise<DailyLine[]>
  /** Records today's send for her; false if one is already recorded. */
  claim(memberId: string, day: string, kind: NudgeKind): Promise<boolean>
  send(c: Candidate, m: Message): Promise<SendResult>
  markOk(subscriptionId: string): Promise<void>
  markFailed(subscriptionId: string): Promise<void>
  remove(subscriptionId: string): Promise<void>
}

export const QUIET_DAYS = 7
const DAY_MS = 86_400_000
const dayNumber = (date: string) => Math.round(Date.parse(`${date}T00:00:00Z`) / DAY_MS)

export const dubaiToday = (now: Date): string => new Date(now.getTime() + 4 * 3_600_000).toISOString().slice(0, 10)

export function dueKind(lastCheckInDay: string | null, today: string): NudgeKind | null {
  if (!lastCheckInDay) return null
  const away = dayNumber(today) - dayNumber(lastCheckInDay)
  if (away >= 1 && away < QUIET_DAYS) return 'daily'
  if (away === QUIET_DAYS) return 'miss_you'
  return null
}

export function messageFor(kind: NudgeKind, line: string | null): Message {
  if (kind === 'miss_you') return { title: 'Bestie misses you', body: 'Check in when you are ready. Your day is waiting.', url: '/plan' }
  return { title: 'Your day is ready', body: line ?? 'Check in and Bestie will plan your day.', url: '/plan' }
}

/** Constant-time comparison; an empty or missing token never matches. */
export function tokenMatches(given: string | undefined | null, expected: string | undefined | null): boolean {
  if (!given || !expected) return false
  const a = new TextEncoder().encode(given)
  const b = new TextEncoder().encode(expected)
  let diff = a.length ^ b.length
  for (let i = 0; i < b.length; i++) diff |= (a[i] ?? 0) ^ b[i]
  return diff === 0
}

export async function runNudge(deps: NudgeDeps, now: Date) {
  const today = dubaiToday(now)
  const [cands, lines] = await Promise.all([deps.candidates(today), deps.lines()])
  const line = pickLine(lines, { today, personal: false, moment: 'any', goal: null, energy: null, focus: null, weakest: null }, [])
  const byMember = new Map<string, Candidate[]>()
  for (const c of cands) byMember.set(c.memberId, [...(byMember.get(c.memberId) ?? []), c])

  const tally = { day: today, members: 0, sent: 0, gone: 0, failed: 0 }
  for (const [memberId, subs] of byMember) {
    const kind = dueKind(subs[0].lastCheckInDay, today)
    if (!kind) continue
    if (!(await deps.claim(memberId, today, kind))) continue
    tally.members++
    const msg = messageFor(kind, line?.body ?? null)
    for (const s of subs) {
      let result: SendResult
      try {
        result = await deps.send(s, msg)
      } catch (e) {
        console.log(`nudge: send threw for subscription ${s.subscriptionId}: ${e}`)
        result = 'failed'
      }
      try {
        if (result === 'ok') { tally.sent++; await deps.markOk(s.subscriptionId) }
        else if (result === 'gone') { tally.gone++; await deps.remove(s.subscriptionId) }
        else { tally.failed++; await deps.markFailed(s.subscriptionId) }
      } catch (e) {
        console.log(`nudge: could not record the result for subscription ${s.subscriptionId}: ${e}`)
      }
    }
  }
  return tally
}
