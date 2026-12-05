import { describe, expect, it } from 'vitest'
import type { PlaceCard } from '../../wellness/functionClient/admin'
import { activityApproveBody, eventApproveBody, placeApproveBody, placeDraftOf, placeProblemField, rejectBody } from './edit'

const card: PlaceCard = {
  id: 'p', name: 'Core', status: 'pending', source: 'google', areaText: 'JLT', website: null, listingUrl: null, openingHours: null,
  position: { lat: 1, lng: 2 }, nearest: null,
  activities: [
    { itemId: 'a1', title: 'Reformer', status: 'pending', priceMinAed: 150, priceMaxAed: 180, durationMin: 50, priceSource: null },
    { itemId: 'a2', title: 'Mat', status: 'pending', priceMinAed: 80, priceMaxAed: 95, durationMin: null, priceSource: null },
    { itemId: 'a3', title: 'Old', status: 'approved', priceMinAed: 1, priceMaxAed: 2, durationMin: null, priceSource: null },
  ],
  signals: [{ id: 's1', kind: 'ladies', text: 'Ladies-only mornings', evidenceUrl: 'https://x' }],
}
const both = new Set(['a1', 'a2'])

describe('placeApproveBody', () => {
  it('a plain approve lists every waiting activity, ticked or not, with no prices', () => {
    expect(placeApproveBody(card, new Set(['a1']), null)).toEqual({
      decision: 'approved',
      activities: [{ catalogueItemId: 'a1', approve: true }, { catalogueItemId: 'a2', approve: false }],
    })
  })
  it('an untouched edit form sends a plain approve', () => {
    expect(placeApproveBody(card, both, placeDraftOf(card)).decision).toBe('approved')
  })
  it('sends only what changed, prices as numbers and as a whole pair', () => {
    const d = placeDraftOf(card)
    d.name = ' Core Reform '
    d.acts.a1 = { min: '150', max: '200', mins: '50' }
    d.acts.a2 = { min: '80', max: '95', mins: '45' }
    d.signals.s1 = 'Ladies-only weekday mornings'
    expect(placeApproveBody(card, both, d)).toEqual({
      decision: 'edited_approved',
      activities: [
        { catalogueItemId: 'a1', approve: true, priceMinAed: 150, priceMaxAed: 200 },
        { catalogueItemId: 'a2', approve: true, durationMin: 45 },
      ],
      edits: { name: 'Core Reform', signals: [{ id: 's1', text: 'Ladies-only weekday mornings' }] },
    })
  })
  it('a price-only edit carries no empty edits object', () => {
    const d = placeDraftOf(card)
    d.acts.a1 = { min: '150', max: '200', mins: '50' }
    expect(placeApproveBody(card, both, d)).toEqual({
      decision: 'edited_approved',
      activities: [{ catalogueItemId: 'a1', approve: true, priceMinAed: 150, priceMaxAed: 200 }, { catalogueItemId: 'a2', approve: true }],
    })
  })
  it('stored surrounding spaces are not a change', () => {
    const spaced = { ...card, name: ' Core ', signals: [{ ...card.signals[0], text: 'Ladies-only mornings ' }] }
    expect(placeApproveBody(spaced, both, placeDraftOf(spaced)).decision).toBe('approved')
  })
  it('ignores changes to an unticked activity', () => {
    const d = placeDraftOf(card)
    d.acts.a2 = { min: '1', max: '2', mins: '' }
    expect(placeApproveBody(card, new Set(['a1']), d).decision).toBe('approved')
  })
})

describe('activity and event bodies', () => {
  it('an activity with no change approves plainly', () => {
    expect(activityApproveBody(card.activities[0], { min: '150', max: '180', mins: '50' })).toEqual({ decision: 'approved' })
    expect(activityApproveBody(card.activities[0], { min: '150', max: '180', mins: '60' })).toEqual({ decision: 'edited_approved', edits: { durationMin: 60 } })
  })
  it('an event sends only the changed fields', () => {
    const e = { title: 'Run club', timeNote: 'Fridays', endsOn: null }
    expect(eventApproveBody(e, { title: 'Run club', timeNote: 'Fridays', endsOn: '' })).toEqual({ decision: 'approved' })
    expect(eventApproveBody(e, { title: 'Run club', timeNote: 'Fridays 7pm', endsOn: '2026-12-20' })).toEqual({
      decision: 'edited_approved', edits: { timeNote: 'Fridays 7pm', endsOn: '2026-12-20' },
    })
  })
  it('a rejection carries its reason and only a real note', () => {
    expect(rejectBody('too_far', '  ')).toEqual({ decision: 'rejected', reason: 'too_far' })
    expect(rejectBody('other', ' a note ')).toEqual({ decision: 'rejected', reason: 'other', note: 'a note' })
  })
})

describe('placeProblemField', () => {
  it('puts a price problem under the activity that caused it', () => {
    const d = placeDraftOf(card)
    d.acts.a2 = { min: '100', max: '90', mins: '' }
    expect(placeProblemField("Check the prices: the lowest can't be above the highest.", card, both, d)).toBe('act:a2')
  })
  it('puts a name problem under the name, anything else under the form', () => {
    const d = placeDraftOf(card)
    expect(placeProblemField('Give it a name.', card, both, d)).toBe('name')
    expect(placeProblemField('Something went wrong. Try again.', card, both, d)).toBe('form')
  })
})
