/** The pure places module: localise the catalogue for her area, cut a shortlist, build a maps link. */
import { describe, expect, it } from 'vitest'
import { cheapestFitting, localise, shortlistFor, mapsUrl, venuesNear, type PlaceOffer } from './placesNearby'
import type { CatalogueItem } from './bestie'

const TODAY = '2026-12-22'
const daysAgo = (n: number) => new Date(Date.UTC(2026, 11, 22 - n, 12)).toISOString()
// Dubai Marina centre is 25.08, 55.14; 0.009 degrees of latitude is about 1 km.
const at = (km: number) => ({ lat: 25.08 + km * 0.009, lng: 55.14 })
const offer = (o: Partial<PlaceOffer> & { km: number }): PlaceOffer => {
  const { km, ...rest } = o
  return {
    placeId: 'p', catalogueItemId: 'i1', name: 'Studio', area: 'Dubai Marina', ...at(km),
    googlePlaceId: null, priceMaxAed: 100, durationMin: null, priceCheckedAt: daysAgo(1), ...rest,
  }
}
const item = (extra: Partial<CatalogueItem> = {}) =>
  ({ id: 'i1', slug: 'reformer', title: 'Reformer', needsPlace: true, costAed: 200, durationMin: 60, ...extra }) as CatalogueItem

describe('localise', () => {
  it('an item without needsPlace is untouched', () => {
    const it1 = item({ needsPlace: false })
    const got = localise([it1], [offer({ km: 1 })], 'Dubai Marina', TODAY).get('i1')!
    expect(got.scope).toBeNull()
    expect(got.item).toEqual(it1)
    expect(got.travelMin).toBe(0)
  })

  it('no fresh venue nearby gives scope none', () => {
    const offers = [offer({ placeId: 'far', km: 7 }), offer({ placeId: 'old', km: 1, priceCheckedAt: daysAgo(61) })]
    const got = localise([item()], offers, 'Dubai Marina', TODAY).get('i1')!
    expect(got.scope).toBe('none')
    expect(got.item.costAed).toBe(200)
    expect(got.travelMin).toBe(0)
  })

  it('a price checked exactly 60 days ago is still fresh', () => {
    const got = localise([item()], [offer({ km: 1, priceCheckedAt: daysAgo(60) })], 'Dubai Marina', TODAY).get('i1')!
    expect(got.scope).toBe('nearby')
  })

  it('nearby takes the cheapest fresh venue, ties by distance', () => {
    const offers = [
      offer({ placeId: 'a', km: 1, priceMaxAed: 180 }),
      offer({ placeId: 'b', km: 3, priceMaxAed: 140, durationMin: 45 }),
    ]
    const got = localise([item()], offers, 'Dubai Marina', TODAY).get('i1')!
    expect(got.scope).toBe('nearby')
    expect(got.item.costAed).toBe(140)
    expect(got.item.durationMin).toBe(45)
    expect(got.travelMin).toBe(20)
  })

  it('Somewhere else has no centre: every place item is none', () => {
    const got = localise([item()], [offer({ km: 1 })], 'Somewhere else', TODAY).get('i1')!
    expect(got.scope).toBe('none')
    expect(got.item.costAed).toBe(200)
    expect(localise([item()], [offer({ km: 1 })], 'Nowhere', TODAY).get('i1')!.scope).toBe('none')
  })
})

describe('shortlistFor', () => {
  it('is nearest first, at most 3, within money and minutes', () => {
    const offers = [
      offer({ placeId: 'e', km: 4, name: 'E' }),
      offer({ placeId: 'b2', km: 2, name: 'B' }),
      offer({ placeId: 'b1', km: 2, name: 'A' }),
      offer({ placeId: 'a', km: 1, name: 'Z' }),
      offer({ placeId: 'pricey', km: 0.5, priceMaxAed: 500 }),
      offer({ placeId: 'slow', km: 0.6, durationMin: 200 }),
    ]
    const got = shortlistFor('i1', 60, offers, 'Dubai Marina', TODAY, 300, 100)
    expect(got.map((g) => g.placeId)).toEqual(['a', 'b1', 'b2'])
    expect(got[0]).toEqual({ placeId: 'a', km: 1, travelMin: 20, costAed: 100, activityMin: 60 })
  })

  it('leaves out other items, stale and far venues, and Somewhere else', () => {
    const offers = [
      offer({ placeId: 'other', km: 1, catalogueItemId: 'i2' }),
      offer({ placeId: 'old', km: 1, priceCheckedAt: daysAgo(61) }),
      offer({ placeId: 'far', km: 7 }),
    ]
    expect(shortlistFor('i1', 60, offers, 'Dubai Marina', TODAY, 300, 300)).toEqual([])
    expect(shortlistFor('i1', 60, [offer({ km: 1 })], 'Somewhere else', TODAY, 300, 300)).toEqual([])
  })
})

describe('venuesNear and cheapestFitting', () => {
  // The reviewer's case: A is cheaper but too long for 70 minutes; B costs more and fits.
  const offers = [
    offer({ placeId: 'A', name: 'A', km: 1, priceMaxAed: 150, durationMin: 60 }),
    offer({ placeId: 'B', name: 'B', km: 1.05, priceMaxAed: 180, durationMin: 45 }),
    offer({ placeId: 'C', name: 'C', km: 2, priceMaxAed: 180, durationMin: 45 }),
    offer({ placeId: 'old', km: 0.5, priceMaxAed: 10, priceCheckedAt: daysAgo(61) }),
  ]
  const near = venuesNear('i1', 50, offers, 'Dubai Marina', TODAY)

  it('venuesNear lists every fresh nearby venue, nearest first, with its own minutes and travel there and back', () => {
    expect(near.map((v) => [v.placeId, v.costAed, v.activityMin, v.travelMin])).toEqual([['A', 150, 60, 20], ['B', 180, 45, 20], ['C', 180, 45, 20]])
    expect(venuesNear('i1', 50, offers, 'Somewhere else', TODAY)).toEqual([])
  })

  it('cheapestFitting takes the cheapest venue that fits money and minutes, ties by distance', () => {
    expect(cheapestFitting(near, 500, 500)?.placeId).toBe('A')
    expect(cheapestFitting(near, 500, 70)?.placeId).toBe('B') // A needs 80 minutes; B and C tie on price, B is nearer
    expect(cheapestFitting(near, 170, 70)).toBeNull()
    expect(cheapestFitting([], 500, 500)).toBeNull()
  })
})

describe('mapsUrl', () => {
  it('uses the place id when there is one', () => {
    expect(mapsUrl({ name: 'Studio A', googlePlaceId: 'ChIJ123', lat: 25.08, lng: 55.14 }))
      .toBe('https://www.google.com/maps/search/?api=1&query=Studio%20A&query_place_id=ChIJ123')
    expect(mapsUrl({ name: 'Studio A', googlePlaceId: null, lat: 25.08, lng: 55.14 }))
      .toBe('https://www.google.com/maps/search/?api=1&query=Studio%20A%2025.08%2C55.14')
  })
})
