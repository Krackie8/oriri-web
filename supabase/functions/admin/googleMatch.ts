/**
 * The sweep's Google match: one Text Search (New) call per place find, to get the Google place ID, a
 * position and the maps link. Deno-free so vitest can import it under Node; index.tsx passes the key,
 * fetch and the reserve function (bestie.reserve_google_calls).
 *
 * - One `search` call is reserved first (cap 4,000 a month); a refused reservation is 'paused' with no fetch.
 * - A 6-second limit covers the call. Any failure is 'unavailable'. The key goes only in a request header.
 * - A result counts only when it is inside the Dubai bounds and its normalised name shares at least 60%
 *   of the longer name's words with the find's name (the one normaliser in sweepRuns.ts).
 */

import { normaliseName } from './sweepRuns.ts'

export type PlaceMatch = { placeId: string; name: string; lat: number; lng: number; mapsUri: string | null }
export type MatchResult = PlaceMatch | 'noMatch' | 'paused' | 'unavailable'

export const SEARCH_CAP = 4000
const LIMIT_MS = 6000
const MIN_SHARED = 0.6
const BOUNDS = { latMin: 24.75, latMax: 25.4, lngMin: 54.9, lngMax: 55.6 }

const rec = (v: unknown): Record<string, unknown> =>
  (v && typeof v === 'object' && !Array.isArray(v) ? v : {}) as Record<string, unknown>

/** Shared words over the longer of the two names, so a short name never matches a longer one (0 when either has none). */
export function sharedWords(resultName: string, queryName: string): number {
  const result = normaliseName(resultName).split(' ').filter(Boolean)
  const queryWords = normaliseName(queryName).split(' ').filter(Boolean)
  const query = new Set(queryWords)
  if (result.length === 0 || query.size === 0) return 0
  return result.filter((w) => query.has(w)).length / Math.max(result.length, queryWords.length)
}

const inDubai = (lat: number, lng: number): boolean =>
  lat >= BOUNDS.latMin && lat <= BOUNDS.latMax && lng >= BOUNDS.lngMin && lng <= BOUNDS.lngMax

export async function matchPlace(
  q: { name: string; area: string },
  key: string,
  fetchFn: typeof fetch,
  reserve: (kind: 'search', n: number, cap: number) => Promise<boolean>,
): Promise<MatchResult> {
  if (!(await reserve('search', 1, SEARCH_CAP))) return 'paused'
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), LIMIT_MS)
  const aborted = new Promise<never>((_, reject) => {
    ctl.signal.addEventListener('abort', () => reject(new Error('timed out')))
  })
  aborted.catch(() => {}) // never an unhandled rejection when nothing is racing it
  try {
    const res = await Promise.race([
      fetchFn('https://places.googleapis.com/v1/places:searchText', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': key,
          'X-Goog-FieldMask': 'places.id,places.displayName,places.location,places.googleMapsUri',
        },
        body: JSON.stringify({ textQuery: `${q.name}, ${q.area}, Dubai`, maxResultCount: 5 }),
        signal: ctl.signal,
      }),
      aborted,
    ])
    if (!res.ok) return 'unavailable'
    const data = rec(await Promise.race([res.json(), aborted]))
    for (const raw of Array.isArray(data.places) ? data.places : []) {
      const p = rec(raw)
      const id = typeof p.id === 'string' ? p.id : ''
      const name = typeof rec(p.displayName).text === 'string' ? (rec(p.displayName).text as string) : ''
      const lat = rec(p.location).latitude
      const lng = rec(p.location).longitude
      if (!id || !name || typeof lat !== 'number' || typeof lng !== 'number') continue
      if (!inDubai(lat, lng) || sharedWords(name, q.name) < MIN_SHARED) continue
      return { placeId: id, name, lat, lng, mapsUri: typeof p.googleMapsUri === 'string' ? p.googleMapsUri : null }
    }
    return 'noMatch'
  } catch {
    return 'unavailable'
  } finally {
    clearTimeout(timer)
    ctl.abort()
  }
}
