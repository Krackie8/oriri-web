/**
 * Approved venues near her: fit the catalogue with real numbers, cut a shortlist,
 * build a maps link. Pure: no I/O.
 */
import { centreOf, distanceKm, travelMin, NEARBY_KM } from './areas.ts'
import type { CatalogueItem } from './bestie.ts'

export interface PlaceOffer {
  placeId: string
  catalogueItemId: string
  name: string
  area: string | null
  lat: number
  lng: number
  googlePlaceId: string | null
  priceMaxAed: number
  durationMin: number | null
  priceCheckedAt: string
}

export const PRICE_FRESH_DAYS = 60
export const SHORTLIST_MAX = 3

const DAY_MS = 86_400_000
const DUBAI_OFFSET_MS = 4 * 3_600_000

/** A price is fresh when its Dubai date is no older than `today` minus 60 days. */
function isFresh(priceCheckedAt: string, today: string): boolean {
  const checkedMs = Date.parse(priceCheckedAt)
  const todayMs = Date.parse(`${today}T00:00:00Z`)
  if (Number.isNaN(checkedMs) || Number.isNaN(todayMs)) return false
  const checkedDubai = new Date(checkedMs + DUBAI_OFFSET_MS).toISOString().slice(0, 10)
  const oldest = new Date(todayMs - PRICE_FRESH_DAYS * DAY_MS).toISOString().slice(0, 10)
  return checkedDubai >= oldest
}

interface Near { offer: PlaceOffer; km: number }

/** Fresh venues for one item within NEARBY_KM of her area's centre, nearest first, ties by name. */
function nearbyFor(itemId: string, offers: PlaceOffer[], area: string, today: string): Near[] {
  const centre = centreOf(area)
  if (!centre) return []
  return offers
    .filter((o) => o.catalogueItemId === itemId && isFresh(o.priceCheckedAt, today))
    .map((offer) => ({ offer, km: distanceKm(centre, offer) }))
    .filter((n) => n.km <= NEARBY_KM)
    .sort((a, b) => a.km - b.km || a.offer.name.localeCompare(b.offer.name))
}

/** A place-needing item fitted with real numbers: cost and minutes of its cheapest fresh nearby venue (ties: nearest), plus travel there and back. */
export interface Localised { item: CatalogueItem; scope: 'nearby' | 'none' | null; travelMin: number }

export function localise(catalogue: CatalogueItem[], offers: PlaceOffer[], area: string, today: string): Map<string, Localised> {
  const out = new Map<string, Localised>()
  for (const item of catalogue) {
    if (!item.needsPlace) {
      out.set(item.id, { item, scope: null, travelMin: 0 })
      continue
    }
    // nearbyFor is nearest first, so a stable sort on price keeps distance then name as tie-breaks.
    const best = [...nearbyFor(item.id, offers, area, today)].sort((a, b) => a.offer.priceMaxAed - b.offer.priceMaxAed)[0]
    if (!best) {
      out.set(item.id, { item, scope: 'none', travelMin: 0 })
      continue
    }
    out.set(item.id, {
      item: { ...item, costAed: best.offer.priceMaxAed, durationMin: best.offer.durationMin ?? item.durationMin },
      scope: 'nearby',
      travelMin: 2 * travelMin(best.km),
    })
  }
  return out
}

export interface ShortlistEntry { placeId: string; km: number; travelMin: number; costAed: number; activityMin: number }

/** Every fresh venue near her for one item, nearest first (ties by name), with its own minutes and travel there and back. */
export function venuesNear(itemId: string, catalogueMin: number, offers: PlaceOffer[], area: string, today: string): ShortlistEntry[] {
  return nearbyFor(itemId, offers, area, today).map(({ offer, km }) => ({
    placeId: offer.placeId, km: Math.round(km * 10) / 10, travelMin: 2 * travelMin(km), costAed: offer.priceMaxAed,
    activityMin: offer.durationMin ?? catalogueMin,
  }))
}

const fitsIn = (v: ShortlistEntry, money: number, minutes: number) => v.costAed <= money && v.activityMin + v.travelMin <= minutes

/** The cheapest of `venues` (nearest first) within `money` and `minutes` (activity + travel); ties go to the nearer, then the name. */
export function cheapestFitting(venues: ShortlistEntry[], money: number, minutes: number): ShortlistEntry | null {
  let best: ShortlistEntry | null = null
  for (const v of venues) if (fitsIn(v, money, minutes) && (!best || v.costAed < best.costAed)) best = v
  return best
}

/** Up to 3 eligible venues within `money` and `minutes` (activity + travel both ways), nearest first, ties by name. */
export function shortlistFor(
  itemId: string,
  catalogueMin: number,
  offers: PlaceOffer[],
  area: string,
  today: string,
  money: number,
  minutes: number,
): ShortlistEntry[] {
  return venuesNear(itemId, catalogueMin, offers, area, today).filter((v) => fitsIn(v, money, minutes)).slice(0, SHORTLIST_MAX)
}

export function mapsUrl(p: { name: string; googlePlaceId: string | null; lat: number; lng: number }): string {
  const base = 'https://www.google.com/maps/search/?api=1'
  if (p.googlePlaceId) return `${base}&query=${encodeURIComponent(p.name)}&query_place_id=${encodeURIComponent(p.googlePlaceId)}`
  return `${base}&query=${encodeURIComponent(`${p.name} ${p.lat},${p.lng}`)}`
}
