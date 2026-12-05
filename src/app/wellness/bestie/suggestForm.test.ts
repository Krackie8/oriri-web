import { describe, expect, it } from 'vitest'
import { SUGGEST_AREAS, SUGGEST_PILLARS, suggestionProblem, validSuggestion, type SuggestionForm } from './suggestForm'

const ok: SuggestionForm = { name: 'Studio Nine', website: 'https://studionine.ae', area: 'Dubai Marina', pillar: 'move' }

describe('validSuggestion', () => {
  it('takes a name, an https link, an area and a pillar', () => {
    expect(validSuggestion(ok)).toBe(true)
    expect(suggestionProblem(ok)).toBeNull()
  })
  it('refuses http:// links', () => {
    expect(validSuggestion({ ...ok, website: 'http://studionine.ae' })).toBe(false)
  })
  it('refuses empty names and blank links', () => {
    expect(validSuggestion({ ...ok, name: '   ' })).toBe(false)
    expect(validSuggestion({ ...ok, website: '' })).toBe(false)
  })
  it('needs an area and a pillar', () => {
    expect(validSuggestion({ ...ok, area: '' })).toBe(false)
    expect(validSuggestion({ ...ok, pillar: '' })).toBe(false)
  })
  it('refuses a link that is not an address', () => {
    expect(validSuggestion({ ...ok, website: 'https://' })).toBe(false)
    expect(validSuggestion({ ...ok, website: 'studionine.ae' })).toBe(false)
  })
})

describe('the choices', () => {
  it('areas are the Home areas plus Dubai (other), never Somewhere else', () => {
    expect(SUGGEST_AREAS).toContain('Dubai Marina')
    expect(SUGGEST_AREAS.at(-1)).toBe('Dubai (other)')
    expect(SUGGEST_AREAS).not.toContain('Somewhere else')
  })
  it('pillars read Move, Meal, Mindset, Meet up', () => {
    expect(SUGGEST_PILLARS).toEqual([
      { value: 'move', label: 'Move' }, { value: 'meal', label: 'Meal' },
      { value: 'mindset', label: 'Mindset' }, { value: 'meet_up', label: 'Meet up' },
    ])
  })
})
