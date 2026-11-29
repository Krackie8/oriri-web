import { describe, it, expect } from 'vitest'
import {
  placeParams, activityParams, ACTIVITY_SQL, EVENT_SQL, CONTENT_SQL, eventParams, contentParams, undoParams, undoFromJson, decideResultFrom, PLACE_SQL,
  UNDO_DECISION_SQL, undoDecisionParams, undoDecisionResultFrom,
} from './catalogueQuery'

const A = '00000000-0000-4000-8000-000000000001'
const P = '00000000-0000-4000-8000-000000000002'
const I = '00000000-0000-4000-8000-000000000003'

describe('placeParams', () => {
  it('maps camelCase to the snake_case json, approve stays a boolean, absent prices are omitted', () => {
    const [actor, place, decision, reason, note, acts, edits] = placeParams(A, P, {
      decision: 'rejected', reason: 'closed', note: 'n',
      activities: [
        { catalogueItemId: I, approve: false },
        { catalogueItemId: P, approve: true, priceMinAed: 0, priceMaxAed: 90, durationMin: 60 },
      ],
      edits: { name: 'N', signals: [{ id: I, text: 't' }] },
    })
    expect([actor, place, decision, reason, note]).toEqual([A, P, 'rejected', 'closed', 'n'])
    expect(JSON.parse(acts as string)).toEqual([
      { catalogue_item_id: I, approve: false },
      { catalogue_item_id: P, approve: true, price_min_aed: 0, price_max_aed: 90, duration_min: 60 },
    ])
    expect(JSON.parse(edits as string)).toEqual({ name: 'N', signals: [{ id: I, text: 't' }] })
  })
  it('passes null for absent reason, note and edits', () => {
    const p = placeParams(A, P, { decision: 'approved', activities: [] })
    expect(p.slice(3, 5)).toEqual([null, null])
    expect(p[5]).toBe('[]')
    expect(p[6]).toBeNull()
  })
  it('the statement names every parameter', () => { expect(PLACE_SQL).toContain('$7::text::jsonb') })
})

describe('the other params', () => {
  it('activity edits are snake_case with absent keys omitted', () => {
    const p = activityParams(A, P, I, { decision: 'edited_approved', edits: { priceMaxAed: 5 } })
    expect(p.slice(0, 3)).toEqual([A, P, I])
    expect(JSON.parse(p[6] as string)).toEqual({ price_max_aed: 5 })
  })
  it('event edits', () => {
    const p = eventParams(A, I, { decision: 'approved', edits: { title: 'T', timeNote: 'x', endsOn: '2026-12-01' } })
    expect(JSON.parse(p[5] as string)).toEqual({ title: 'T', time_note: 'x', ends_on: '2026-12-01' })
    expect(eventParams(A, I, { decision: 'approved' })[5]).toBeNull()
  })
  it('content and undo', () => {
    expect(contentParams(A, I, { decision: 'removed' })).toEqual([A, I, 'removed', null])
    expect(undoParams(A, I)).toEqual([A, I])
  })
})

describe('results', () => {
  it('a known decide result passes, anything else throws', () => {
    expect(decideResultFrom('decided')).toBe('decided')
    expect(decideResultFrom('notPending')).toBe('notPending')
    expect(() => decideResultFrom('boom')).toThrow()
    expect(() => decideResultFrom(undefined)).toThrow()
  })
  it('undo snake_case comes back camelCase', () => {
    expect(undoFromJson({ result: 'undone', rejected: 2, restored: 1, skipped: [{ change_id: 7, field: 'name' }] }))
      .toEqual({ result: 'undone', rejected: 2, restored: 1, skipped: [{ changeId: 7, field: 'name' }], held: 0 })
  })
  it('undo reads held, and defaults it to 0', () => {
    expect(undoFromJson({ result: 'undone', held: 3 }).held).toBe(3)
    expect(undoFromJson({ result: 'undone' }).held).toBe(0)
  })
  it('undo with only a result gets zero counts', () => {
    expect(undoFromJson({ result: 'stillRunning' })).toEqual({ result: 'stillRunning', rejected: 0, restored: 0, skipped: [], held: 0 })
  })
  it('an unknown undo result throws', () => {
    expect(() => undoFromJson({ result: 'x' })).toThrow()
    expect(() => undoFromJson(null)).toThrow()
  })
})

describe('undo decision', () => {
  it('the SQL is the one function call', () => {
    expect(UNDO_DECISION_SQL).toBe('select bestie.undo_catalogue_decision($1::uuid, $2, $3::uuid, $4::uuid, $5::uuid) as result')
  })
  it('passes nulls for the ids the target does not use', () => {
    expect(undoDecisionParams(A, 'place', { placeId: P })).toEqual([A, 'place', P, null, null])
    expect(undoDecisionParams(A, 'place_activity', { placeId: P, itemId: I })).toEqual([A, 'place_activity', P, I, null])
    expect(undoDecisionParams(A, 'event', { itemId: I })).toEqual([A, 'event', null, I, null])
    expect(undoDecisionParams(A, 'content', { contentId: P })).toEqual([A, 'content', null, null, P])
  })
  it('a known result passes, anything else throws', () => {
    for (const r of ['undone', 'alreadyUndone', 'tooLate', 'notYours', 'changedSince', 'notFound']) {
      expect(undoDecisionResultFrom(r)).toBe(r)
    }
    expect(() => undoDecisionResultFrom('boom')).toThrow()
    expect(() => undoDecisionResultFrom(undefined)).toThrow()
  })
})

describe('the decision statements', () => {
  it('take every jsonb param as JSON text through ::text::jsonb (postgres.js would double-encode a string typed jsonb)', () => {
    for (const sql of [PLACE_SQL, ACTIVITY_SQL, EVENT_SQL, CONTENT_SQL]) {
      expect(sql).not.toMatch(/\$\d+::jsonb/)
    }
    expect(PLACE_SQL).toContain('$6::text::jsonb')
    expect(PLACE_SQL).toContain('$7::text::jsonb')
    expect(ACTIVITY_SQL).toContain('$7::text::jsonb')
    expect(EVENT_SQL).toContain('$6::text::jsonb')
  })
  it('an absent edits is a null param, not the string "null"', () => {
    expect(placeParams(A, P, { decision: 'approved', activities: [] })[6]).toBeNull()
    expect(activityParams(A, P, I, { decision: 'approved' })[6]).toBeNull()
    expect(eventParams(A, I, { decision: 'approved' })[5]).toBeNull()
  })
})
