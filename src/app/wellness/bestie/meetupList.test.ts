import { describe, it, expect } from 'vitest'
import { meetupSummaries, eventDateLabel } from './meetupList'

const today = '2026-12-03'

describe('meetupSummaries', () => {
  const moments = [
    { id: '1', title: 'Coffee and Connection', type: 'recap' as const, date: '2026-05-02', description: 'A morning of coffee.' },
    { id: '2', title: 'Sunset walk', type: 'upcoming' as const, date: '2026-12-13', description: 'Easy 5k.' },
    { id: '3', title: 'No date yet', type: 'upcoming' as const },
    { id: '4', title: 'Recap dated ahead', type: 'recap' as const, date: '2026-12-20' },
  ]
  const events = [
    { id: 'a', title: 'Sunset Pilates & Stars', date: '2026-11-22', partner: 'Ferfernanda', description: 'Pilates on the sand.' },
    { id: 'b', title: 'Sound bath', date: '2026-12-03', category: 'Mind' },
    { id: 'c', title: 'Breathwork', date: '2026-12-05' },
  ]
  const { upcoming, past } = meetupSummaries(moments, events, today)

  it('lists upcoming meet-ups and events soonest first, today included, with Home event ids', () => {
    expect(upcoming.map((x) => x.id)).toEqual(['e-b', 'e-c', 'm-2'])
  })

  it('lists past ones and every recap most recent first, skipping undated', () => {
    expect(past.map((x) => x.id)).toEqual(['m-4', 'e-a', 'm-1'])
  })

  it('tags Stepsisters, the partner, the category, or a default', () => {
    const tag = (id: string) => [...upcoming, ...past].find((x) => x.id === id)!.tag
    expect(tag('m-2')).toBe('Stepsisters')
    expect(tag('e-a')).toBe('Ferfernanda')
    expect(tag('e-b')).toBe('Mind')
    expect(tag('e-c')).toBe('Wellness event')
  })

  it('keeps the description, empty when missing', () => {
    expect(past.find((x) => x.id === 'e-a')!.description).toBe('Pilates on the sand.')
    expect(upcoming.find((x) => x.id === 'e-c')!.description).toBe('')
  })

  it('is empty with no data', () => {
    expect(meetupSummaries([], [], today)).toEqual({ upcoming: [], past: [] })
  })
})

describe('eventDateLabel', () => {
  it('shows weekday, day and month this year', () => {
    expect(eventDateLabel('2026-11-22', today)).toBe('Sun 22 Nov')
  })
  it('adds the year for another year', () => {
    expect(eventDateLabel('2025-05-02', today)).toBe('Fri 2 May 2025')
  })
})
