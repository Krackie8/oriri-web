import { afterEach, describe, expect, it, vi } from 'vitest'
import { Hono } from 'hono'
import { GOOGLE_CAPS, PLACE_SOURCE_SQL, getPlaceLive, liveFor, mentions, orderReviews, placeSourceFrom, publishedAt, type LiveDeps } from './placesLive'

const ID = '11111111-1111-4111-8111-111111111111'
const KEY = 'SECRET-KEY-123'
const POS = { lat: 25.07, lng: 55.145 }
const PNG = new Uint8Array([255, 216, 255, 224, 1, 2, 3])
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u))

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
const photos = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `places/X/photos/P${i}`, authorAttributions: [{ displayName: `Person ${i}`, uri: 'u' }] }))
const detailsBody = (over: Record<string, unknown> = {}) => ({
  photos: photos(5),
  reviews: [
    { text: { text: 'Great coffee' }, authorAttribution: { displayName: 'A' }, relativePublishTimeDescription: '1 week ago' },
    { originalText: { text: 'Staff were lovely' }, authorAttribution: { displayName: 'B' }, relativePublishTimeDescription: '2 weeks ago' },
    { authorAttribution: { displayName: 'C' }, relativePublishTimeDescription: 'x' },
    { text: { text: 'LADIES only mornings' }, authorAttribution: { displayName: 'D' }, relativePublishTimeDescription: '3 weeks ago' },
  ],
  googleMapsUri: 'https://maps.google.com/?cid=1',
  ...over,
})

type Call = { url: string; headers: Record<string, string> }
function fakeFetch(opts: { details?: () => Response | Promise<Response>; photo?: () => Response; map?: () => Response } = {}) {
  const calls: Call[] = []
  const fn = vi.fn(async (input: unknown, init?: { headers?: Record<string, string> }) => {
    const url = String(input)
    calls.push({ url, headers: init?.headers ?? {} })
    if (url.includes('/media?')) return (opts.photo ?? (() => json({ photoUri: `https://lh3.example/${url.split('/photos/')[1].split('/')[0]}` })))()
    if (url.includes('staticmap')) return (opts.map ?? (() => new Response(PNG, { status: 200 })))()
    return (opts.details ?? (() => json(detailsBody())))()
  })
  return { fn: fn as unknown as typeof fetch, calls }
}
function fakeReserve(refuse: string[] = []) {
  const log: { kind: string; n: number; cap: number }[] = []
  const fn = async (kind: 'details' | 'photo' | 'map', n: number, cap: number) => { log.push({ kind, n, cap }); return !refuse.includes(kind) }
  return { fn, log }
}
const NOW = () => new Date('2026-11-28T10:00:00Z')

function run(over: Partial<LiveDeps> & { source?: string; sourceId?: string; refuse?: string[] } = {}, id = ID) {
  const f = fakeFetch()
  const r = fakeReserve(over.refuse)
  const { source, sourceId, refuse: _refuse, ...rest } = over
  void _refuse
  const deps: LiveDeps = {
    placeSource: async () => ({ source: source ?? 'google', sourceId: sourceId ?? 'X', lat: POS.lat, lng: POS.lng }),
    key: KEY, fetch: f.fn, reserve: r.fn, now: NOW, ...rest,
  }
  const app = new Hono()
  app.get('/p/:placeId/live', (c) => getPlaceLive(c, deps))
  return { app, f, r, go: () => app.request(`/p/${id}/live`) }
}

afterEach(() => { vi.useRealTimers() })

describe('mentions and orderReviews', () => {
  it('matches whole words only, case-insensitively', () => {
    expect(mentions('LADIES only')).toBe(true)
    expect(mentions('Very comfortable chairs')).toBe(true)
    expect(mentions('safely')).toBe(false)
    expect(mentions('unsafe')).toBe(false)
    expect(mentions('Great coffee')).toBe(false)
  })
  it('puts mentioning reviews first and keeps Google order when there are no times', () => {
    const rs = ['Great coffee', 'Staff were lovely', 'Nice', 'LADIES only mornings'].map((text) => ({ text, author: 'a', when: 'w', mentions: mentions(text) }))
    expect(orderReviews(rs).map((r) => r.text)).toEqual(['Staff were lovely', 'LADIES only mornings', 'Great coffee', 'Nice'])
  })
})

describe('newest first', () => {
  const r = (text: string, at: number | null) => ({ text, mentions: mentions(text), at })
  it('sorts each part newest first, undated last in Google order', () => {
    const rs = [r('old', 1), r('undated one', null), r('new', 9), r('staff old', 2), r('undated two', null), r('staff new', 8), r('mid', 5)]
    expect(orderReviews(rs).map((x) => x.text)).toEqual(['staff new', 'staff old', 'new', 'mid', 'old', 'undated one', 'undated two'])
  })
  it('reads RFC 3339 times and ignores anything else', () => {
    expect(publishedAt('2026-11-01T10:00:00.123456Z')).toBe(Date.parse('2026-11-01T10:00:00Z') + 123)
    expect(publishedAt('nope')).toBeNull()
    expect(publishedAt(undefined)).toBeNull()
  })
  it('orders the returned reviews by publishTime and does not return it', async () => {
    const at = (text: string, publishTime?: string) => ({ text: { text }, authorAttribution: { displayName: 'a' }, relativePublishTimeDescription: 'w', publishTime })
    const f = fakeFetch({ details: () => json({ reviews: [at('a', '2026-01-01T00:00:00Z'), at('b'), at('c', '2026-06-01T00:00:00Z')] }) })
    const live = await liveFor('X', null, KEY, f.fn, { reserve: fakeReserve().fn, now: NOW })
    if (live.state !== 'live') throw new Error('not live')
    expect(live.reviews.map((x) => x.text)).toEqual(['c', 'a', 'b'])
    expect(Object.keys(live.reviews[0]).sort()).toEqual(['author', 'mentions', 'text', 'when'])
  })
})

describe('placeSourceFrom', () => {
  it('maps a row, numerics to numbers', () => {
    expect(PLACE_SOURCE_SQL).toBe('select source, source_id, lat, lng from bestie.places where id = $1::uuid')
    expect(placeSourceFrom({ source: 'google', source_id: 'X', lat: '25.07', lng: '55.145' })).toEqual({ source: 'google', sourceId: 'X', lat: 25.07, lng: 55.145 })
    expect(placeSourceFrom({ source: 'manual', source_id: null, lat: null, lng: null })).toEqual({ source: 'manual', sourceId: '', lat: null, lng: null })
  })
  it('gives null for no row', () => {
    expect(placeSourceFrom(undefined)).toBeNull()
    expect(placeSourceFrom(null)).toBeNull()
  })
})

describe('liveFor', () => {
  const opts = (r = fakeReserve(), now = NOW) => ({ reserve: r.fn, now })
  it('is notConnected with no key and makes no call', async () => {
    const f = fakeFetch()
    expect(await liveFor('X', POS, null, f.fn, opts())).toEqual({ state: 'notConnected' })
    expect(f.calls).toHaveLength(0)
  })
  it('fetches only 3 photos, sends the key as a header, and never returns it', async () => {
    const f = fakeFetch()
    const r = fakeReserve()
    const live = await liveFor('X', POS, KEY, f.fn, opts(r))
    expect(f.calls.filter((c) => c.url.includes('/media?'))).toHaveLength(3)
    expect(f.calls[0].url).toBe('https://places.googleapis.com/v1/places/X')
    expect(f.calls[0].headers['X-Goog-Api-Key']).toBe(KEY)
    expect(f.calls[0].headers['X-Goog-FieldMask']).toBe('photos,reviews,googleMapsUri')
    expect(f.calls.find((c) => c.url.includes('/media?'))!.url).toContain('/v1/places/X/photos/P0/media?maxWidthPx=800&skipHttpRedirect=true')
    expect(f.calls.find((c) => c.url.includes('staticmap'))!.url).toContain('center=25.07,55.145&zoom=15&size=640x240&scale=1&format=jpg&markers=25.07,55.145&key=')
    expect(JSON.stringify(live)).not.toContain(KEY)
    expect(live).toMatchObject({ state: 'live', photosPaused: false, mapPaused: false, listingUrl: 'https://maps.google.com/?cid=1' })
    if (live.state !== 'live') throw new Error('not live')
    expect(live.photos).toHaveLength(3)
    expect(live.photos[0]).toEqual({ url: 'https://lh3.example/P0', by: ['Person 0'] })
    expect(live.mapImage).toBe(`data:image/jpeg;base64,${b64(PNG)}`)
    expect(live.reviews.map((x) => x.text)).toEqual(['Staff were lovely', 'LADIES only mornings', 'Great coffee'])
    expect(live.reviews[0]).toEqual({ text: 'Staff were lovely', author: 'B', when: '2 weeks ago', mentions: true })
    expect(r.log).toEqual([{ kind: 'details', n: 1, cap: 900 }, { kind: 'photo', n: 3, cap: 900 }, { kind: 'map', n: 1, cap: 9000 }])
  })
  it('caps reviews at 5', async () => {
    const reviews = Array.from({ length: 8 }, (_, i) => ({ text: { text: `r${i}` }, authorAttribution: { displayName: 'a' }, relativePublishTimeDescription: 'w' }))
    const f = fakeFetch({ details: () => json(detailsBody({ reviews })) })
    const live = await liveFor('X', POS, KEY, f.fn, opts())
    if (live.state !== 'live') throw new Error('not live')
    expect(live.reviews).toHaveLength(5)
  })
  it('is live with empty lists when Google has no photos or reviews', async () => {
    const f = fakeFetch({ details: () => json({}) })
    const r = fakeReserve()
    const live = await liveFor('X', POS, KEY, f.fn, opts(r))
    expect(live).toMatchObject({ state: 'live', photos: [], reviews: [], listingUrl: null })
    expect(r.log.map((x) => x.kind)).toEqual(['details', 'map'])
  })
  it('is unavailable when details answer 403 or 500', async () => {
    for (const status of [403, 500]) {
      const f = fakeFetch({ details: () => json({ error: 'x' }, status) })
      expect(await liveFor('X', POS, KEY, f.fn, opts())).toEqual({ state: 'unavailable' })
    }
  })
  it('aborts the request when it finishes, so photo fetches cannot outlive it', async () => {
    const signals: AbortSignal[] = []
    const base = fakeFetch()
    const fn = (async (input: unknown, init?: { signal?: AbortSignal }) => {
      if (init?.signal) signals.push(init.signal)
      return (base.fn as unknown as (i: unknown, n?: unknown) => Promise<Response>)(input, init)
    }) as unknown as typeof fetch
    await liveFor('X', POS, KEY, fn, opts())
    expect(signals.length).toBeGreaterThan(0)
    expect(signals.every((s) => s.aborted)).toBe(true)
  })
  it('is unavailable after 6 seconds when fetch never resolves', async () => {
    vi.useFakeTimers()
    const never = (() => new Promise(() => {})) as unknown as typeof fetch
    const p = liveFor('X', POS, KEY, never, opts())
    let settled = false
    void p.then(() => { settled = true })
    await vi.advanceTimersByTimeAsync(5900)
    expect(settled).toBe(false)
    await vi.advanceTimersByTimeAsync(200)
    expect(await p).toEqual({ state: 'unavailable' })
  })
  it('gives mapImage null when the map call fails, photos kept', async () => {
    const f = fakeFetch({ map: () => new Response('no', { status: 500 }) })
    const live = await liveFor('X', POS, KEY, f.fn, opts())
    if (live.state !== 'live') throw new Error('not live')
    expect(live.mapImage).toBeNull()
    expect(live.photos).toHaveLength(3)
  })
  it('drops a photo whose call fails', async () => {
    let n = 0
    const f = fakeFetch({ photo: () => (n++ === 1 ? new Response('x', { status: 500 }) : json({ photoUri: `https://lh3.example/${n}` })) })
    const live = await liveFor('X', POS, KEY, f.fn, opts())
    if (live.state !== 'live') throw new Error('not live')
    expect(live.photos).toHaveLength(2)
  })
  it('is paused until the first of next month, with no fetch, when details are refused', async () => {
    const f = fakeFetch()
    expect(await liveFor('X', POS, KEY, f.fn, opts(fakeReserve(['details'])))).toEqual({ state: 'paused', until: '2026-12-01' })
    expect(f.calls).toHaveLength(0)
    const live = await liveFor('X', POS, KEY, f.fn, opts(fakeReserve(['details']), () => new Date('2026-12-31T23:00:00Z')))
    expect(live).toEqual({ state: 'paused', until: '2027-01-01' })
  })
  it('sets photosPaused and makes no photo call when photos are refused', async () => {
    const f = fakeFetch()
    const live = await liveFor('X', POS, KEY, f.fn, opts(fakeReserve(['photo'])))
    if (live.state !== 'live') throw new Error('not live')
    expect(live).toMatchObject({ photosPaused: true, photos: [] })
    expect(live.reviews.length).toBeGreaterThan(0)
    expect(f.calls.some((c) => c.url.includes('/media?'))).toBe(false)
  })
  it('sets mapPaused and makes no map call when the map is refused', async () => {
    const f = fakeFetch()
    const live = await liveFor('X', POS, KEY, f.fn, opts(fakeReserve(['map'])))
    if (live.state !== 'live') throw new Error('not live')
    expect(live).toMatchObject({ mapPaused: true, mapImage: null })
    expect(f.calls.some((c) => c.url.includes('staticmap'))).toBe(false)
  })
  it('reserves before every call: one reservation unit per fetch', async () => {
    const f = fakeFetch()
    const r = fakeReserve()
    await liveFor('X', POS, KEY, f.fn, opts(r))
    expect(r.log.reduce((s, x) => s + x.n, 0)).toBe(f.calls.length)
  })
  it('skips the map with no position, without reserving', async () => {
    const f = fakeFetch()
    const r = fakeReserve()
    const live = await liveFor('X', null, KEY, f.fn, opts(r))
    if (live.state !== 'live') throw new Error('not live')
    expect(live).toMatchObject({ mapImage: null, mapPaused: false })
    expect(r.log.some((x) => x.kind === 'map')).toBe(false)
  })
})

describe('getPlaceLive', () => {
  it('404s a non-UUID id', async () => {
    const t = run({}, 'nope')
    const res = await t.go()
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ problem: "That's no longer here." })
  })
  it('404s an unknown place', async () => {
    const t = run({ placeSource: async () => null })
    expect((await t.go()).status).toBe(404)
  })
  it('answers notOnGoogle for a non-google place, with no call', async () => {
    const t = run({ source: 'manual' })
    const res = await t.go()
    expect(await res.json()).toEqual({ data: { state: 'notOnGoogle' } })
    expect(t.f.calls).toHaveLength(0)
  })
  it('answers live data wrapped in data, without the key', async () => {
    const t = run()
    const res = await t.go()
    expect(res.status).toBe(200)
    const text = await res.text()
    expect(text).not.toContain(KEY)
    expect(JSON.parse(text).data.state).toBe('live')
  })
  it('answers unavailable for a google place with no source id, without reserving or fetching', async () => {
    const t = run({ sourceId: '' })
    expect(await (await t.go()).json()).toEqual({ data: { state: 'unavailable' } })
    expect(t.f.calls).toHaveLength(0)
    expect(t.r.log).toHaveLength(0)
  })
  it('answers notConnected with no key', async () => {
    const t = run({ key: null })
    expect(await (await t.go()).json()).toEqual({ data: { state: 'notConnected' } })
  })
  it('500s without leaking when a dependency throws', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const t = run({ placeSource: async () => { throw new Error('db down') } })
    const res = await t.go()
    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ problem: 'Something went wrong. Try again.' })
    spy.mockRestore()
  })
  it('exposes the caps', () => {
    expect(GOOGLE_CAPS).toEqual({ details: 900, photo: 900, map: 9000 })
  })
})
