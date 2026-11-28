/**
 * Catalogue review: live photos, reviews and a map from Google for one place. Nothing from Google is
 * stored or logged. Deno-free so vitest can import it under Node; index.tsx builds the deps.
 *
 * - Every Google call is reserved first (bestie.reserve_google_calls, via deps.reserve) against GOOGLE_CAPS.
 * - One AbortController with a 6-second limit covers all the calls together.
 * - The API key goes out only in request headers / the map URL; it never appears in anything returned
 *   (photo URLs are Google's photoUri; the map goes back as a base64 data: string) and is never logged.
 */

import type { Context } from 'hono'
import { isUuid } from './members.ts'

export type LiveReview = { text: string; author: string; when: string; mentions: boolean }
export type Live =
  | { state: 'paused'; until: string }
  | { state: 'live'; photosPaused: boolean; mapPaused: boolean; photos: { url: string; by: string[] }[]; reviews: LiveReview[]; mapImage: string | null; listingUrl: string | null }
  | { state: 'notConnected' }
  | { state: 'unavailable' }
  | { state: 'notOnGoogle' }

export type PlaceSource = { source: string; sourceId: string; lat: number | null; lng: number | null }
export type GoogleKind = 'details' | 'photo' | 'map'

export interface LiveDeps {
  /** Runs PLACE_SOURCE_SQL (via placeSourceFrom); null when there is no such place. */
  placeSource(id: string): Promise<PlaceSource | null>
  /** The Google key, or null when none is set. */
  key: string | null
  fetch: typeof fetch
  /** bestie.reserve_google_calls(kind, n, cap): true when the calls may be made. */
  reserve(kind: GoogleKind, n: number, cap: number): Promise<boolean>
  now: () => Date
}

export const GOOGLE_CAPS = { details: 900, photo: 900, map: 9000 }
export const PLACE_SOURCE_SQL = 'select source, source_id, lat, lng from bestie.places where id = $1::uuid'

const MAX_PHOTOS = 3
const MAX_REVIEWS = 5
const LIMIT_MS = 6000
const REVIEW_WORDS = ['women', 'woman', 'ladies', 'lady', 'female', 'comfortable', 'safe', 'staff', 'instructor', 'atmosphere', 'calm', 'vibe']
const WORDS = new RegExp(`\\b(?:${REVIEW_WORDS.join('|')})\\b`, 'i')

export const mentions = (text: string): boolean => WORDS.test(text)

/**
 * Reviews that mention a review word first, then the rest. Within each part the newest comes first
 * (`at` is the publish time in ms); reviews with no time go last in their part, in Google's order.
 */
export function orderReviews<T extends { mentions: boolean; at?: number | null }>(rs: T[]): T[] {
  const newestFirst = (a: T, b: T): number => {
    const x = a.at ?? null
    const y = b.at ?? null
    if (x === null && y === null) return 0
    if (x === null) return 1
    if (y === null) return -1
    return y - x
  }
  return [...rs.filter((r) => r.mentions).sort(newestFirst), ...rs.filter((r) => !r.mentions).sort(newestFirst)]
}

/** Google's RFC 3339 publishTime as milliseconds, or null when absent or unreadable. */
export function publishedAt(v: unknown): number | null {
  if (typeof v !== 'string') return null
  const t = Date.parse(v)
  return Number.isFinite(t) ? t : null
}

/** Maps the PLACE_SOURCE_SQL row (numerics arrive as strings). */
export function placeSourceFrom(row: unknown): PlaceSource | null {
  if (!row || typeof row !== 'object') return null
  const r = row as Record<string, unknown>
  const n = (v: unknown): number | null => {
    if (v === null || v === undefined) return null
    const x = Number(v)
    return Number.isFinite(x) ? x : null
  }
  return {
    source: String(r.source ?? ''),
    sourceId: typeof r.source_id === 'string' ? r.source_id : '',
    lat: n(r.lat),
    lng: n(r.lng),
  }
}

const rec = (v: unknown): Record<string, unknown> =>
  (v && typeof v === 'object' && !Array.isArray(v) ? v : {}) as Record<string, unknown>
const str = (v: unknown): string | null => (typeof v === 'string' ? v : null)

function firstOfNextMonth(now: Date): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toISOString().slice(0, 10)
}

function toBase64(bytes: Uint8Array): string {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

export async function liveFor(
  sourceId: string,
  pos: { lat: number; lng: number } | null,
  key: string | null,
  fetchFn: typeof fetch,
  opts: { reserve: LiveDeps['reserve']; now: () => Date },
): Promise<Live> {
  if (!key) return { state: 'notConnected' }
  if (!(await opts.reserve('details', 1, GOOGLE_CAPS.details))) return { state: 'paused', until: firstOfNextMonth(opts.now()) }

  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), LIMIT_MS)
  const aborted = new Promise<never>((_, reject) => {
    ctl.signal.addEventListener('abort', () => reject(new Error('timed out')))
  })
  aborted.catch(() => {}) // never an unhandled rejection when nothing is racing it

  const get = (url: string, headers: Record<string, string> = {}): Promise<Response> =>
    Promise.race([fetchFn(url, { headers, signal: ctl.signal }), aborted])
  const ok = async (url: string, headers?: Record<string, string>): Promise<Response> => {
    const res = await get(url, headers)
    if (!res.ok) throw new Error(`status ${res.status}`)
    return res
  }

  try {
    let d: Record<string, unknown>
    try {
      const res = await ok(`https://places.googleapis.com/v1/places/${encodeURIComponent(sourceId)}`, {
        'X-Goog-Api-Key': key,
        'X-Goog-FieldMask': 'photos,reviews,googleMapsUri',
      })
      d = rec(await Promise.race([res.json(), aborted]))
    } catch {
      return { state: 'unavailable' }
    }

    const reviews: (LiveReview & { at: number | null })[] = []
    for (const raw of Array.isArray(d.reviews) ? d.reviews : []) {
      const r = rec(raw)
      const text = str(rec(r.text).text) ?? str(rec(r.originalText).text)
      if (!text) continue
      reviews.push({ text, author: str(rec(r.authorAttribution).displayName) ?? '', when: str(r.relativePublishTimeDescription) ?? '', mentions: mentions(text), at: publishedAt(r.publishTime) })
    }

    const wanted = (Array.isArray(d.photos) ? d.photos : []).map(rec).filter((p) => str(p.name)).slice(0, MAX_PHOTOS)
    let photosPaused = false
    let photoJob: Promise<{ url: string; by: string[] }[]> = Promise.resolve([])
    if (wanted.length > 0) {
      if (await opts.reserve('photo', wanted.length, GOOGLE_CAPS.photo)) {
        photoJob = Promise.all(wanted.map(async (p) => {
          try {
            const res = await ok(`https://places.googleapis.com/v1/${p.name as string}/media?maxWidthPx=800&skipHttpRedirect=true`, { 'X-Goog-Api-Key': key })
            const url = str(rec(await Promise.race([res.json(), aborted])).photoUri)
            const by = (Array.isArray(p.authorAttributions) ? p.authorAttributions : []).map((a) => str(rec(a).displayName)).filter((n): n is string => !!n)
            return url ? { url, by } : null
          } catch { return null }
        })).then((ps) => ps.filter((p): p is { url: string; by: string[] } => p !== null))
      } else photosPaused = true
    }

    let mapPaused = false
    let mapJob: Promise<string | null> = Promise.resolve(null)
    if (pos) {
      if (await opts.reserve('map', 1, GOOGLE_CAPS.map)) {
        const at = `${pos.lat},${pos.lng}`
        mapJob = (async () => {
          try {
            const res = await ok(`https://maps.googleapis.com/maps/api/staticmap?center=${at}&zoom=15&size=640x240&scale=1&format=jpg&markers=${at}&key=${encodeURIComponent(key)}`)
            const bytes = new Uint8Array(await Promise.race([res.arrayBuffer(), aborted]))
            return bytes.length ? `data:image/jpeg;base64,${toBase64(bytes)}` : null
          } catch { return null }
        })()
      } else mapPaused = true
    }

    const [photos, mapImage] = await Promise.all([photoJob, mapJob])
    return {
      state: 'live', photosPaused, mapPaused, photos,
      reviews: orderReviews(reviews).slice(0, MAX_REVIEWS).map(({ at: _at, ...r }) => r), mapImage, listingUrl: str(d.googleMapsUri),
    }
  } finally {
    clearTimeout(timer)
    ctl.abort() // photo fetches can't outlive the request
  }
}

const failed = (c: Context, err: unknown) => {
  console.error('admin/placesLive: live read failed', (err as { message?: string } | null)?.message)
  return c.json({ problem: 'Something went wrong. Try again.' }, 500)
}

export async function getPlaceLive(c: Context, deps: LiveDeps): Promise<Response> {
  const id = c.req.param('placeId') ?? ''
  if (!isUuid(id)) return c.json({ problem: "That's no longer here." }, 404)
  try {
    const src = await deps.placeSource(id)
    if (!src) return c.json({ problem: "That's no longer here." }, 404)
    if (src.source !== 'google') return c.json({ data: { state: 'notOnGoogle' } satisfies Live }, 200)
    // Nothing to ask Google about: no reserve, no fetch.
    if (!src.sourceId) return c.json({ data: { state: 'unavailable' } satisfies Live }, 200)
    const pos = src.lat !== null && src.lng !== null ? { lat: src.lat, lng: src.lng } : null
    const live = await liveFor(src.sourceId, pos, deps.key, deps.fetch, { reserve: deps.reserve, now: deps.now })
    return c.json({ data: live }, 200)
  } catch (err) { return failed(c, err) }
}
