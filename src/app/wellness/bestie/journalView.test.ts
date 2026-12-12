import { describe, expect, it } from 'vitest'
import { journalSummary } from './journalView'

const NOW = new Date('2026-12-12T05:00:00Z') // Saturday 09:00 in Dubai
const e = (title: string, completedAt: string) => ({ title, completedAt })

describe('journalSummary', () => {
  it('counts the 30 days and this week from Monday, and names the latest', () => {
    expect(journalSummary([e('Mat Pilates flow', '2026-12-11T10:00:00Z'), e('Sunset walk', '2026-12-07T10:00:00Z'), e('Yoga class', '2026-12-06T10:00:00Z')], NOW)).toEqual({
      counts: '3 done in the last 30 days · 2 this week',
      latest: 'Latest: Mat Pilates flow, Fri 11 Dec',
    })
  })
  it('weeks and dates are Dubai ones', () => {
    // Sunday 21:00 UTC is Monday 01:00 in Dubai.
    expect(journalSummary([e('Sunset walk', '2026-12-06T21:00:00Z')], NOW)).toEqual({
      counts: '1 done in the last 30 days · 1 this week', latest: 'Latest: Sunset walk, Mon 7 Dec',
    })
  })
  it('leaves this week out when there is nothing in it', () => {
    expect(journalSummary([e('Yoga class', '2026-12-01T10:00:00Z')], NOW).counts).toBe('1 done in the last 30 days')
  })
  it('has a line for a quiet 30 days', () => {
    expect(journalSummary([], NOW)).toEqual({ counts: 'Nothing ticked in the last 30 days.', latest: null })
  })
})
