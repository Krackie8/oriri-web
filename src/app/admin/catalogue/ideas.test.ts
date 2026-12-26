import { describe, expect, it } from 'vitest'
import { ideaLine, ideaName, missedLine } from './ideas'

const idea = { activity: 'padel', pillar: 'move', phrase: 'Play padel', times: 4, withSomeone: 3, areas: [{ area: 'JLT', times: 2 }, { area: 'Al Quoz', times: 1 }], decision: null }
describe('ideaLine', () => {
  it('says the Pillar, how often, in company, and where', () => {
    expect(ideaLine(idea)).toBe('Move · 4 times · 3 with someone · JLT 2, Al Quoz 1')
    expect(ideaLine({ ...idea, pillar: 'mindset', times: 1, withSomeone: 0, areas: [] })).toBe('Me Time · Once')
  })
})
describe('ideaName', () => {
  it('tells one activity in two Pillars apart', () => {
    expect([idea, { ...idea, pillar: 'meet_up' }].map(ideaName)).toEqual(['Play padel (Move)', 'Play padel (Meet)'])
  })
})
describe('missedLine', () => {
  it('is a count, and nothing when none were missed', () => {
    expect(missedLine({ missed: 0, entries: 5 })).toBeNull()
    expect(missedLine({ missed: 1, entries: 1 })).toBe('Bestie didn’t recognise 1 of 1 entry. Nobody can read those.')
    expect(missedLine({ missed: 3, entries: 12 })).toBe('Bestie didn’t recognise 3 of 12 entries. Nobody can read those.')
  })
})
