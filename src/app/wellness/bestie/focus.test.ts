import { describe, expect, it } from 'vitest'
import { FOCUSES, FOCUS_LINE, PILLAR_NAME, focusOf, joinNames, moreLine, namesOf } from './focus'

describe('focusOf: what she wants to focus on, from today\'s answers or older ones', () => {
  it('keeps her picks in the order she tapped them, whatever goals sit beside them', () => {
    expect(focusOf({ focus: ['meet_up', 'move'] })).toEqual(['meet_up', 'move'])
    expect(focusOf({ focus: ['meal'], goals: ['Connect'] })).toEqual(['meal'])
  })
  it('reads the old goals as Move, Meal and Me Time, plus Meet when she ticked Connect', () => {
    expect(focusOf({ goals: ['Focus'] })).toEqual(['move', 'meal', 'mindset'])
    expect(focusOf({ goals: ['Glow', 'Connect'] })).toEqual(['move', 'meal', 'mindset', 'meet_up'])
  })
  it('is empty with neither', () => {
    expect(focusOf({})).toEqual([])
    expect(focusOf({ goals: [] })).toEqual([])
  })
})

describe('the Pillars as she reads them', () => {
  it('has the names and lines, in the order they are always shown', () => {
    expect(FOCUSES.map((f) => [PILLAR_NAME[f], FOCUS_LINE[f]])).toEqual([
      ['Move', 'A walk, a stretch or a class'],
      ['Meal', 'Something good to eat or drink'],
      ['Me Time', 'A podcast, a book or a massage'],
      ['Meet', 'Coffee with a friend, a call to family'],
    ])
  })
  it('joins them into words, in that order however she tapped them', () => {
    expect(joinNames(['meal'])).toBe('Meal')
    expect(joinNames(['meal', 'move'])).toBe('Move and Meal')
    expect(joinNames(['meet_up', 'mindset', 'move'])).toBe('Move, Me Time and Meet')
    expect(joinNames([])).toBe('')
    expect(namesOf(['meet_up', 'meal'])).toEqual(['Meal', 'Meet'])
  })
})

it('the line under "Bestie\'s pick" matches how many more there are', () => {
  expect(moreLine(2)).toBe("Bestie's pick is first. Two more below if you'd rather.")
  expect(moreLine(1)).toBe("Bestie's pick is first. One more below if you'd rather.")
  expect(moreLine(0)).toBeNull()
})
