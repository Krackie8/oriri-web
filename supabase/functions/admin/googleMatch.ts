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

export const inDubai = (lat: number, lng: number): boolean =>
  lat >= BOUNDS.latMin && lat <= BOUNDS.latMax && lng >= BOUNDS.lngMin && lng <= BOUNDS.lngMax

/**
 * One outbound GET/POST under the 6-second limit, which covers both the fetch and the body: the parsed body as an
 * object, or null for a non-2xx answer, an error or a timeout. Shared by the Google calls and the content sources.
 */
export async function timedJson(url: string, init: RequestInit, fetchFn: typeof fetch): Promise<Record<string, unknown> | null> {
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), LIMIT_MS)
  const aborted = new Promise<never>((_, reject) => {
    ctl.signal.addEventListener('abort', () => reject(new Error('timed out')))
  })
  aborted.catch(() => {}) // never an unhandled rejection when nothing is racing it
  try {
    const res = await Promise.race([fetchFn(url, { ...init, signal: ctl.signal }), aborted])
    if (!res.ok) return null
    return rec(await Promise.race([res.json(), aborted]))
  } catch {
    return null
  } finally {
    clearTimeout(timer)
    ctl.abort()
  }
}

/**
 * The one way the sweep calls Google: reserve first (refused is 'paused', nothing fetched), then `timedJson`, and
 * hand the parsed body to `read`. Any failure is 'unavailable'. `read` answers its result, or 'unavailable' for a
 * body it can't use.
 */
async function googleCall<T>(
  reserved: () => Promise<boolean>,
  url: string,
  init: RequestInit,
  fetchFn: typeof fetch,
  read: (data: Record<string, unknown>) => T | 'unavailable',
): Promise<T | 'paused' | 'unavailable'> {
  if (!(await reserved())) return 'paused'
  const data = await timedJson(url, init, fetchFn)
  return data ? read(data) : 'unavailable'
}

export function matchPlace(
  q: { name: string; area: string },
  key: string,
  fetchFn: typeof fetch,
  reserve: (kind: 'search', n: number, cap: number) => Promise<boolean>,
): Promise<MatchResult> {
  return googleCall<PlaceMatch | 'noMatch'>(
    () => reserve('search', 1, SEARCH_CAP),
    'https://places.googleapis.com/v1/places:searchText',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': key,
        'X-Goog-FieldMask': 'places.id,places.displayName,places.location,places.googleMapsUri',
      },
      body: JSON.stringify({ textQuery: `${q.name}, ${q.area}, Dubai`, maxResultCount: 5 }),
    },
    fetchFn,
    (data) => {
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
    },
  )
}

export type PlaceFacts = { lat: number; lng: number; openingHours: unknown; closed: boolean }
export type RefreshResult = PlaceFacts | 'paused' | 'unavailable'

export const REFRESH_CAP = 800

/**
 * A refresh: one Place Details (New) call for an approved place's Google ID, for its position, weekly hours
 * and whether it has closed for good. One `refresh` call is reserved first (cap 800 a month). Only the stable
 * parts of the hours are kept ({ periods, weekdayDescriptions }): Google's `openNow` and next-open/close times
 * change with the time of the call and would make every refresh look like a change.
 */
export function refreshFromGoogle(
  placeId: string,
  key: string,
  fetchFn: typeof fetch,
  reserve: (kind: 'refresh', n: number, cap: number) => Promise<boolean>,
): Promise<RefreshResult> {
  return googleCall<PlaceFacts>(
    () => reserve('refresh', 1, REFRESH_CAP),
    `https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`,
    { method: 'GET', headers: { 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': 'location,regularOpeningHours,businessStatus' } },
    fetchFn,
    (data) => {
      const lat = rec(data.location).latitude
      const lng = rec(data.location).longitude
      if (typeof lat !== 'number' || typeof lng !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lng)) return 'unavailable'
      const hours = rec(data.regularOpeningHours)
      const stable: Record<string, unknown> = {}
      if (hours.periods !== undefined) stable.periods = hours.periods
      if (hours.weekdayDescriptions !== undefined) stable.weekdayDescriptions = hours.weekdayDescriptions
      return { lat, lng, openingHours: Object.keys(stable).length > 0 ? stable : null, closed: data.businessStatus === 'CLOSED_PERMANENTLY' }
    },
  )
}
