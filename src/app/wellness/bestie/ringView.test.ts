import { describe, expect, it } from 'vitest'
import { ringView, GRADE_FULL_AT, GRADE_BIG_AT, gradeOf } from './ringView'
import { GRADE_FULL_AT as SERVER_FULL, GRADE_BIG_AT as SERVER_BIG, gradeOf as serverGradeOf } from '../../../../supabase/functions/server/game'
import type { PlanItem } from './engine'

const item = (id: string, pillar: PlanItem['pillar'], minutes = 20): PlanItem => ({
  id, pillar, label: id, title: id, venue: '', reason: '', cost: 0, priceLabel: 'Free', minutes, links: [],
})
const three = [item('a', 'move'), item('b', 'meal'), item('c', 'mindset')]
const doneIds = (...ids: string[]) => (id: string) => ids.includes(id)

describe('ringView: today\'s plan as a ring', () => {
  it('counts what is done', () => {
    const v = ringView(three, doneIds('a', 'b'), { closed: false, grade: null }, true)
    expect(v.line).toBe('2 of 3 done today')
    expect(v.doneCount).toBe(2)
    expect(v.grade).toBeNull()
  })

  it('a swap changes the slices', () => {
    const swapped = [three[0], item('d', 'meetup'), three[2]]
    const v = ringView(swapped, doneIds('a'), null, true)
    expect(v.slices).toEqual([
      { id: 'a', pillar: 'move', done: true },
      { id: 'd', pillar: 'meetup', done: false },
      { id: 'c', pillar: 'mindset', done: false },
    ])
  })

  it("a visitor's minute with Bestie alone does not close her ring", () => {
    const v = ringView([item('firstbreath', 'mindset', 0)], doneIds('firstbreath'), null, false)
    expect(v.line).toBe('1 of 1 done today')
    expect(v.grade).toBeNull()
  })

  it('a closed member ring says the server grade', () => {
    expect(ringView(three, doneIds('a', 'b', 'c'), { closed: true, grade: 'big' }, true).line).toBe('Big day')
    expect(ringView(three, doneIds('a', 'b', 'c'), { closed: true, grade: 'full' }, true).line).toBe('Full day')
    expect(ringView(three, doneIds('a', 'b', 'c'), { closed: true, grade: 'light' }, true).line).toBe('Light day')
  })

  it('a member never works out her own grade: the server decides closed, even when every slice looks done', () => {
    const v = ringView(three, doneIds('a', 'b', 'c'), { closed: false, grade: null }, true)
    expect(v.line).toBe('3 of 3 done today')
    expect(v.grade).toBeNull()
  })

  it('an open member ring after a re-Check-in still shows the day so far', () => {
    const v = ringView(three, doneIds('a'), { closed: false, grade: 'light' }, true)
    expect(v.line).toBe('1 of 3 done today · Light day so far')
    expect(v.grade).toBe('light')
  })

  it('a visitor who finished with 20 minutes is told to join', () => {
    const v = ringView([item('a', 'move', 20)], doneIds('a'), null, false)
    expect(v.line).toBe('Light day · Join to keep your Full days')
    expect(v.grade).toBe('light')
  })

  it('a visitor day grades by minutes done', () => {
    const items = [item('a', 'move', 60), item('b', 'meal', 30)]
    expect(ringView(items, doneIds('a', 'b'), null, false).line).toBe('Big day · Join to keep your Full days')
    expect(ringView(items, doneIds('a'), null, false).line).toBe('1 of 2 done today')
    expect(ringView([item('a', 'move', 30)], doneIds('a'), null, false).line).toBe('Full day · Join to keep your Full days')
  })

  it('one Pillar is one slice: any card fills it, and the minutes she did grade it', () => {
    const cards = [item('a', 'meal', 20), item('b', 'meal', 45), item('c', 'meal', 30)]
    const at = (...ids: string[]) => ringView(cards, doneIds(...ids), null, false, true)
    expect(at()).toMatchObject({ slices: [{ pillar: 'meal', done: false }], doneCount: 0, line: '0 of 1 done today', grade: null })
    for (const [ids, grade] of [[['a'], 'light'], [['b'], 'full'], [['c'], 'full'], [['b', 'a'], 'full'], [['a', 'b', 'c'], 'big']] as const) {
      const v = at(...ids)
      expect(v.slices.map((s) => s.done)).toEqual([true])
      expect(v.grade).toBe(grade)
    }
    const breath = [...cards, item('firstbreath', 'mindset', 0)]
    expect(ringView(breath, doneIds('firstbreath'), null, false, true).grade).toBeNull()
    expect(ringView(breath, doneIds('a', 'firstbreath'), null, false, true)).toMatchObject({ grade: 'light', doneCount: 1 })
  })

  it("a Member's one Pillar is done when the server says so, even if the card she ticked is gone", () => {
    const cards = [item('b', 'meal'), item('c', 'meal')]
    expect(ringView(cards, doneIds(), { closed: true, grade: 'full' }, true, true)).toMatchObject({ doneCount: 1, line: 'Full day' })
    expect(ringView(cards, doneIds(), { closed: false, grade: 'light' }, true, true).line).toBe('0 of 1 done today · Light day so far')
  })

  it('an empty plan has no slices', () => {
    expect(ringView([], () => false, null, false).slices).toEqual([])
  })

  it('the browser thresholds equal the server\'s', () => {
    expect(GRADE_FULL_AT).toBe(SERVER_FULL)
    expect(GRADE_BIG_AT).toBe(SERVER_BIG)
    for (const m of [0, 1, 29, 30, 31, 89, 90, 91, 500]) expect(gradeOf(m)).toBe(serverGradeOf(m))
  })
})
