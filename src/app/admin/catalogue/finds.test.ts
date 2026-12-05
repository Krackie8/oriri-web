import { describe, expect, it } from 'vitest'
import type { ListActivity, ListContent, ListEvent, ListPlace } from '../../wellness/functionClient/admin'
import { findsOf, keyOf, nextFind, positionOf } from './finds'

const place = (id: string): ListPlace => ({ id, name: id, areaText: null, short: null, km: null, activities: [], foundAt: '', runId: null, suggestedByMember: false })
const act = (itemId: string): ListActivity => ({ placeId: 'p', itemId, placeName: 'P', title: itemId, priceMinAed: 1, priceMaxAed: 2, durationMin: null, foundAt: '', runId: null })
const ev = (id: string): ListEvent => ({ id, title: id, timeNote: null, endsOn: null, sourceUrl: null, placeId: null, placeName: null, foundAt: '', runId: null })
const content = (id: string): ListContent => ({ id, title: id, kind: 'Video', url: '', heldBecause: null, foundAt: '' })
const list = (p: string[], a: string[], e: string[], c: string[]) => ({ places: p.map(place), activities: a.map(act), events: e.map(ev), content: c.map(content) })
const keys = (l: ReturnType<typeof list>) => findsOf(l)

describe('findsOf', () => {
  it('keeps group order and the list order within each group', () => {
    expect(findsOf(list(['p1', 'p2'], ['a1'], ['e1'], ['c1'])).map(keyOf)).toEqual(['place:p1', 'place:p2', 'activity:p:a1', 'event:e1', 'content:c1'])
  })
})

describe('nextFind', () => {
  const before = keys(list(['p1', 'p2', 'p3'], ['a1'], ['e1'], []))
  it('opens the next find in the same group', () => {
    const after = keys(list(['p2', 'p3'], ['a1'], ['e1'], []))
    expect(keyOf(nextFind(before[0], before, after)!)).toBe('place:p2')
  })
  it('skips finds in the group that are no longer waiting', () => {
    const after = keys(list(['p3'], ['a1'], ['e1'], []))
    expect(keyOf(nextFind(before[0], before, after)!)).toBe('place:p3')
  })
  it('after the last in a group, opens the first of the next group that has any', () => {
    const after = keys(list(['p1'], [], ['e1'], []))
    expect(keyOf(nextFind(before[2], before, after)!)).toBe('event:e1')
  })
  it('does not go back to an earlier find she passed over', () => {
    const after = keys(list(['p1', 'p2'], [], [], []))
    expect(nextFind(before[2], before, after)).toBeNull()
  })
  it('is null with nothing left', () => {
    expect(nextFind(before[4], before, keys(list([], [], [], [])))).toBeNull()
  })
})

describe('positionOf', () => {
  it('counts within the group', () => {
    const f = keys(list(['p1', 'p2'], ['a1', 'a2', 'a3'], [], []))
    expect(positionOf(f[3], f)).toEqual({ index: 1, count: 3 })
  })
})
