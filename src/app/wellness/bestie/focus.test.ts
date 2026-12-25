import { describe, expect, it } from 'vitest'
import type { CatalogueItem } from '../../../../supabase/functions/server/bestie'
import { askedFor as serverAskedFor, focusNote, timeWords as serverTimeWords } from '../../../../supabase/functions/server/focusPlan'
import { FOCUSES, FOCUS_LINE, NONE_LEFT, PILLAR_NAME, askedFor, emptyLine, fitNote, focusOf, ideasHeading, ideasLine, joinNames, namesOf, timeWords, type Focus } from './focus'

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

describe('what an empty day says', () => {
  // The server's own words, so a change there shows up here.
  it('keeps the note of a plan that never had a card', () => {
    for (const note of [focusNote([], ['meal'], [], 'steady', 60), focusNote([], ['move', 'meal'], [], 'steady', 15)]) {
      expect(note).toBeTruthy()
      expect(emptyLine(note)).toBe(note)
    }
  })
  it('never says where her time went once every card is gone', () => {
    const partial = focusNote([], ['move', 'meal', 'meet_up'], ['move', 'meet_up'], 'steady', 15)
    expect(partial).toContain('went to Move and Meet')
    expect(emptyLine(partial)).toBe(NONE_LEFT)
    expect(emptyLine(null)).toBe(NONE_LEFT)
  })
})

describe("a visitor's plan says what a Member's does", () => {
  const item = (f: Focus, durationMin: number) => ({ pillars: [f], energyFit: ['steady'], durationMin }) as CatalogueItem
  it('about a Pillar with no card', () => {
    const sets: Focus[][] = [['move'], ['meal', 'move'], ['meet_up', 'move', 'mindset'], ['mindset', 'meet_up', 'meal', 'move']]
    for (const focus of sets)
      for (let n = 0; n <= focus.length; n++)
        for (const [minutes, shortest] of [[5, 10], [10, 10], [15, 10], [60, 10]]) {
          const covered = focus.slice(0, n)
          expect(fitNote(focus, covered, minutes, shortest)).toBe(focusNote(focus.map((f) => item(f, shortest)), focus, covered, 'steady', minutes))
        }
  })
  it('about why a card is there', () => {
    for (let minutes = 5; minutes <= 720; minutes += 5) expect(timeWords(minutes)).toBe(serverTimeWords(minutes))
    for (const f of FOCUSES) expect(askedFor(f, 60)).toBe(serverAskedFor(item(f, 10), [f], 60))
  })
})

describe('a day for one Pillar', () => {
  it('is headed by its name', () => {
    expect(FOCUSES.map(ideasHeading)).toEqual(['Move ideas for today', 'Meal ideas for today', 'Me Time ideas for today', 'Meet ideas for today'])
  })
  it('before a tick, says how many she may do', () => {
    expect(ideasLine('meal', 3, 3, false)).toBe('Do one, two or all three. Each fits your time on its own.')
    expect(ideasLine('meal', 2, 2, false)).toBe('Do one or both. Each fits your time on its own.')
  })
  it('after it, says the Pillar is done and what is left, until nothing is', () => {
    expect(ideasLine('meal', 3, 2, true)).toBe("That's your Meal done. The others are here if you want more.")
    expect(ideasLine('mindset', 3, 1, true)).toBe("That's your Me Time done. The other is here if you want more.")
    expect(ideasLine('meal', 2, 1, true)).toBe("That's your Meal done. The other is here if you want more.")
    expect(ideasLine('meal', 3, 0, true)).toBe('')
  })
})
