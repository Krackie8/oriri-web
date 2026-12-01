import { describe, expect, it } from 'vitest'
import { MARKETING_ASK, marketingAskShows, marketingWord } from './choicesView'

const ALL_DONE = [{ done: true }, { done: true }]

describe('the marketing question (DEC-029)', () => {
  it('shows once she has completed her whole Day plan and has not been asked', () => {
    expect(marketingAskShows({ bestie: true, marketing: null }, ALL_DONE)).toBe(true)
  })

  it('stays away once she has answered, yes or no', () => {
    expect(marketingAskShows({ bestie: true, marketing: true }, ALL_DONE)).toBe(false)
    expect(marketingAskShows({ bestie: true, marketing: false }, ALL_DONE)).toBe(false)
  })

  it('waits until every item of the plan is done', () => {
    expect(marketingAskShows({ bestie: true, marketing: null }, [{ done: true }, { done: false }])).toBe(false)
    expect(marketingAskShows({ bestie: true, marketing: null }, [])).toBe(false)
  })

  it('does not show before her choices have loaded', () => {
    expect(marketingAskShows(null, ALL_DONE)).toBe(false)
  })

  it('names what she gets, in one short line', () => {
    expect(MARKETING_ASK.line).toBe('Email me Oriri news, events and offers.')
    expect(MARKETING_ASK.yes).toBe('Yes, email me')
    expect(MARKETING_ASK.no).toBe('No thanks')
  })
})

describe('marketing in her Profile', () => {
  it('reads as on, off or not asked yet', () => {
    expect(marketingWord(true)).toBe('On')
    expect(marketingWord(false)).toBe('Off')
    expect(marketingWord(null)).toBe('Not asked yet')
  })
})
