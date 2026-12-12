/** What the closed Journal says. Pure: no React, no I/O. */
import type { JournalEntry } from '../functionClient'

const DAY_MS = 86_400_000
const dubaiDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dubai', year: 'numeric', month: '2-digit', day: '2-digit' })
const named = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dubai', weekday: 'short', day: 'numeric', month: 'short' })

/** "Fri 11 Dec" */
export const journalDate = (iso: string) => named.format(new Date(iso)).replace(',', '')

/** Monday of this week in Dubai, as YYYY-MM-DD. */
function monday(now: Date): string {
  const today = new Date(`${dubaiDay.format(now)}T00:00:00Z`)
  return new Date(today.getTime() - ((today.getUTCDay() + 6) % 7) * DAY_MS).toISOString().slice(0, 10)
}

/** `entries` are her last 30 days, newest first. */
export function journalSummary(entries: Pick<JournalEntry, 'title' | 'completedAt'>[], now: Date): { counts: string; latest: string | null } {
  if (!entries.length) return { counts: 'Nothing ticked in the last 30 days.', latest: null }
  const start = monday(now)
  const week = entries.filter((e) => dubaiDay.format(new Date(e.completedAt)) >= start).length
  return {
    counts: `${entries.length} done in the last 30 days${week ? ` · ${week} this week` : ''}`,
    latest: `Latest: ${entries[0].title}, ${journalDate(entries[0].completedAt)}`,
  }
}
