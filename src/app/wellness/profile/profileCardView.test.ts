import { describe, expect, it } from 'vitest'
import { bloomingPillar, cardHeadline, cardStats, lockedLine, showcasePhotos } from './profileCardView'
import type { JournalEntry, PillarNumbers } from '../functionClient'

const lv = (move: number, meal: number, mindset: number, meet_up: number): PillarNumbers => ({ move, meal, mindset, meet_up })

describe('bloomingPillar', () => {
  it('is the Pillar she grew most in 30 days', () => {
    expect(bloomingPillar(lv(4, 3, 6, 2), lv(2, 2, 3, 1))).toBe('mindset')
    expect(bloomingPillar(lv(5, 3, 3, 2), lv(1, 3, 3, 2))).toBe('move')
  })
  it('a tie in growth goes to her higher Level', () => {
    expect(bloomingPillar(lv(3, 5, 1, 1), lv(2, 4, 1, 1))).toBe('meal')
  })
  it('with no growth it is her highest Level, and a full tie keeps the chart order', () => {
    expect(bloomingPillar(lv(2, 2, 4, 2), lv(2, 2, 4, 2))).toBe('mindset')
    expect(bloomingPillar(lv(1, 1, 1, 1), lv(1, 1, 1, 1))).toBe('move')
  })
})

describe('cardHeadline', () => {
  it('leads with her name and puts her Status under it', () => {
    expect(cardHeadline('Sara', 'Rising Balanced')).toEqual({ title: 'Sara', status: 'Rising Balanced' })
  })
  it('without a name the Status is the headline', () => {
    expect(cardHeadline(null, 'Rising Balanced')).toEqual({ title: 'Rising Balanced', status: null })
    expect(cardHeadline(undefined, 'Rising Balanced')).toEqual({ title: 'Rising Balanced', status: null })
  })
})

describe('cardStats', () => {
  it('Streak days, Badges and Full days, in that order', () => {
    expect(cardStats({ streak: 5, badges: 7, fullDays: 9 })).toEqual([
      { n: 5, label: 'Streak days' },
      { n: 7, label: 'Badges' },
      { n: 9, label: 'Full days' },
    ])
  })
  it('a missing number (an older function) shows 0', () => {
    expect(cardStats({ streak: undefined, badges: 0, fullDays: undefined }).map((s) => s.n)).toEqual([0, 0, 0])
  })
})

describe('showcasePhotos', () => {
  const entry = (id: string, photoUrl: string | null): JournalEntry => ({ completionId: id, title: id, pillars: ['move'], reflection: null, completedAt: '2026-12-19T06:00:00Z', photoUrl })
  it('her latest photos in Journal order, at most six', () => {
    const entries = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((id) => entry(id, `https://x/${id}.jpg`))
    expect(showcasePhotos(entries).map((p) => p.id)).toEqual(['a', 'b', 'c', 'd', 'e', 'f'])
  })
  it('skips Completions without a photo', () => {
    expect(showcasePhotos([entry('a', null), entry('b', 'https://x/b.jpg')])).toEqual([{ id: 'b', url: 'https://x/b.jpg', title: 'b' }])
  })
})

describe('lockedLine', () => {
  it('says how to earn the next Full and Big day steps', () => {
    expect(lockedLine('full_1')).toBe('A day of 30 minutes or more.')
    expect(lockedLine('full_30')).toBe('30 days of 30 minutes or more.')
    expect(lockedLine('big_7')).toBe('7 days of 90 minutes or more.')
  })
})

describe('the card share text', () => {
  it('names her Status, not her name, and links with profile_card and her invite code', async () => {
    const { cardShareText, cardShareLink } = await import('./progressView')
    expect(cardShareText('Rising Balanced', 'abc')).toBe(
      'I’m a Rising Balanced on Oriri. Bestie plans my day around my energy, time and budget. Try it free: https://www.oriri.me/bestie?utm_source=profile_card&utm_medium=share&utm_campaign=profile&ref=abc',
    )
    expect(cardShareLink()).toBe('https://www.oriri.me/bestie?utm_source=profile_card&utm_medium=share&utm_campaign=profile')
  })
})
