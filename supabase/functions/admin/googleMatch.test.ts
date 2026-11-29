import { describe, expect, it, vi } from 'vitest'
import { matchPlace, refreshFromGoogle, sharedWords } from './googleMatch'

const hit = (id: string, name: string, lat: number, lng: number, uri: string | null = 'https://maps.google.com/?cid=1') => ({
  id, displayName: { text: name, languageCode: 'en' }, location: { latitude: lat, longitude: lng }, ...(uri ? { googleMapsUri: uri } : {}),
})
const fetchOf = (places: unknown[], ok = true) =>
  vi.fn(async (_url: unknown, _init?: unknown) => ({ ok, status: ok ? 200 : 500, json: async () => ({ places }) }) as unknown as Response)
const yes = vi.fn(async () => true)
const q = { name: 'Zero Gravity Yoga', area: 'Marina' }

describe('matchPlace', () => {
  it('accepts a result inside Dubai with a similar name', async () => {
    const f = fetchOf([hit('g1', 'Zero Gravity Yoga Dubai', 25.08, 55.14)])
    const r = await matchPlace(q, 'KEY', f as unknown as typeof fetch, yes)
    expect(r).toEqual({ placeId: 'g1', name: 'Zero Gravity Yoga Dubai', lat: 25.08, lng: 55.14, mapsUri: 'https://maps.google.com/?cid=1' })
  })

  it('sends the documented request: reserve first, URL, field mask, body, key in a header', async () => {
    const reserve = vi.fn(async () => true)
    const f = fetchOf([])
    await matchPlace(q, 'KEY', f as unknown as typeof fetch, reserve)
    expect(reserve).toHaveBeenCalledWith('search', 1, 4000)
    const [url, init] = f.mock.calls[0] as [string, RequestInit & { headers: Record<string, string> }]
    expect(url).toBe('https://places.googleapis.com/v1/places:searchText')
    expect(init.method).toBe('POST')
    expect(init.headers['X-Goog-FieldMask']).toBe('places.id,places.displayName,places.location,places.googleMapsUri')
    expect(init.headers['X-Goog-Api-Key']).toBe('KEY')
    expect(JSON.parse(init.body as string)).toEqual({ textQuery: 'Zero Gravity Yoga, Marina, Dubai', maxResultCount: 5 })
    expect(url).not.toContain('KEY')
  })

  it('a same-name place in Abu Dhabi is noMatch', async () => {
    const f = fetchOf([hit('g2', 'Zero Gravity Yoga', 24.45, 54.38)])
    expect(await matchPlace(q, 'KEY', f as unknown as typeof fetch, yes)).toBe('noMatch')
  })

  it('skips an out-of-bounds or dissimilar result and takes the first good one', async () => {
    const f = fetchOf([hit('far', 'Zero Gravity Yoga', 24.45, 54.38), hit('other', 'Burger Joint', 25.1, 55.2), hit('ok', 'Zero Gravity Yoga', 25.1, 55.2, null)])
    expect(await matchPlace(q, 'KEY', f as unknown as typeof fetch, yes)).toMatchObject({ placeId: 'ok', mapsUri: null })
  })

  it('no results is noMatch', async () => {
    expect(await matchPlace(q, 'KEY', fetchOf([]) as unknown as typeof fetch, yes)).toBe('noMatch')
  })

  it('a refused reservation is paused and nothing is fetched', async () => {
    const f = fetchOf([hit('g1', 'Zero Gravity Yoga', 25.08, 55.14)])
    expect(await matchPlace(q, 'KEY', f as unknown as typeof fetch, async () => false)).toBe('paused')
    expect(f).not.toHaveBeenCalled()
  })

  it('a failed or throwing call is unavailable', async () => {
    expect(await matchPlace(q, 'KEY', fetchOf([], false) as unknown as typeof fetch, yes)).toBe('unavailable')
    const boom = vi.fn(async () => { throw new Error('network') })
    expect(await matchPlace(q, 'KEY', boom as unknown as typeof fetch, yes)).toBe('unavailable')
  })

  it('gives up after 6 seconds', async () => {
    vi.useFakeTimers()
    try {
      const hang = vi.fn(() => new Promise<Response>(() => {}))
      const p = matchPlace(q, 'KEY', hang as unknown as typeof fetch, yes)
      await vi.advanceTimersByTimeAsync(6001)
      expect(await p).toBe('unavailable')
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('sharedWords', () => {
  it('is the share of the result words the query has, ignoring case, punctuation and "Dubai"', () => {
    expect(sharedWords('Zero Gravity Yoga Dubai', 'zero gravity yoga')).toBe(1)
    expect(sharedWords("The Yoga Studio", 'Yoga Studio Marina')).toBeCloseTo(2 / 3)
    expect(sharedWords('Yoga', 'Zero Gravity Yoga')).toBeCloseTo(1 / 3)
    expect(sharedWords('Totally Different', 'Zero Gravity')).toBe(0)
    expect(sharedWords('', 'Zero')).toBe(0)
  })
  it('a shorter result name does not match a longer find, and the other way round', async () => {
    const yoga = fetchOf([hit('g', 'Yoga', 25.1, 55.2)])
    expect(await matchPlace(q, 'K', yoga as unknown as typeof fetch, yes)).toBe('noMatch')
    const kite = fetchOf([hit('g', 'Kite Beach', 25.1, 55.2)])
    expect(await matchPlace({ name: 'Kite Beach Surf School', area: 'x' }, 'K', kite as unknown as typeof fetch, yes)).toBe('noMatch')
    const longer = fetchOf([hit('g', 'Kite Beach Surf School', 25.1, 55.2)])
    expect(await matchPlace({ name: 'Kite Beach', area: 'x' }, 'K', longer as unknown as typeof fetch, yes)).toBe('noMatch')
  })
  it('a real near-match is still accepted (3 of 4 words)', async () => {
    const f = fetchOf([hit('g', 'The Zero Gravity Yoga', 25.1, 55.2)])
    expect(await matchPlace(q, 'K', f as unknown as typeof fetch, yes)).toMatchObject({ placeId: 'g' })
  })
  it('a result with too few shared words is refused (2 of 5)', async () => {
    const f = fetchOf([hit('g', 'Zero Gravity Hot Pilates Studio', 25.1, 55.2)])
    expect(await matchPlace({ name: 'Zero Gravity', area: 'x' }, 'K', f as unknown as typeof fetch, yes)).toBe('noMatch')
  })
})

describe('refreshFromGoogle', () => {
  const details = (over: Record<string, unknown> = {}) => ({
    location: { latitude: 25.081, longitude: 55.141 },
    regularOpeningHours: { weekdayDescriptions: ['Monday: 7:00 AM - 9:00 PM'] },
    businessStatus: 'OPERATIONAL',
    ...over,
  })
  const detailsFetch = (body: unknown, ok = true) =>
    vi.fn(async (_url: unknown, _init?: unknown) => ({ ok, status: ok ? 200 : 404, json: async () => body }) as unknown as Response)

  it('reserves one refresh first, then reads Place Details with the field mask and the key in a header', async () => {
    const order: string[] = []
    const reserve = vi.fn(async () => { order.push('reserve'); return true })
    const f = vi.fn(async (_url: unknown, _init?: unknown) => { order.push('fetch'); return { ok: true, status: 200, json: async () => details() } as unknown as Response })
    const r = await refreshFromGoogle('ChIJabc/12', 'KEY', f as unknown as typeof fetch, reserve)
    expect(order).toEqual(['reserve', 'fetch'])
    expect(reserve).toHaveBeenCalledWith('refresh', 1, 800)
    const [url, init] = f.mock.calls[0] as [string, RequestInit & { headers: Record<string, string> }]
    expect(url).toBe('https://places.googleapis.com/v1/places/ChIJabc%2F12')
    expect(init.method).toBe('GET')
    expect(init.headers['X-Goog-FieldMask']).toBe('location,regularOpeningHours,businessStatus')
    expect(init.headers['X-Goog-Api-Key']).toBe('KEY')
    expect(url).not.toContain('KEY')
    expect(r).toEqual({ lat: 25.081, lng: 55.141, openingHours: { weekdayDescriptions: ['Monday: 7:00 AM - 9:00 PM'] }, closed: false })
  })

  it('CLOSED_PERMANENTLY is closed; temporarily closed is not', async () => {
    const perm = await refreshFromGoogle('g', 'K', detailsFetch(details({ businessStatus: 'CLOSED_PERMANENTLY' })) as unknown as typeof fetch, yes)
    expect(perm).toMatchObject({ closed: true })
    const temp = await refreshFromGoogle('g', 'K', detailsFetch(details({ businessStatus: 'CLOSED_TEMPORARILY' })) as unknown as typeof fetch, yes)
    expect(temp).toMatchObject({ closed: false })
  })

  it('keeps only periods and weekdayDescriptions, so two replies that differ in openNow give equal hours', async () => {
    const periods = [{ open: { day: 1, hour: 7, minute: 0 }, close: { day: 1, hour: 21, minute: 0 } }]
    const a = await refreshFromGoogle('g', 'K', detailsFetch(details({ regularOpeningHours: { periods, weekdayDescriptions: ['Mon'], openNow: true, nextCloseTime: '2026-11-29T17:00:00Z' } })) as unknown as typeof fetch, yes)
    const b = await refreshFromGoogle('g', 'K', detailsFetch(details({ regularOpeningHours: { periods, weekdayDescriptions: ['Mon'], openNow: false, nextOpenTime: '2026-11-30T03:00:00Z' } })) as unknown as typeof fetch, yes)
    expect(a).toEqual(b)
    expect(a).toMatchObject({ openingHours: { periods, weekdayDescriptions: ['Mon'] } })
    expect(JSON.stringify(a)).not.toContain('openNow')
  })

  it('no opening hours given is null, not a failure', async () => {
    const r = await refreshFromGoogle('g', 'K', detailsFetch(details({ regularOpeningHours: undefined })) as unknown as typeof fetch, yes)
    expect(r).toMatchObject({ openingHours: null })
  })

  it('a refused reservation is paused and nothing is fetched', async () => {
    const f = detailsFetch(details())
    expect(await refreshFromGoogle('g', 'K', f as unknown as typeof fetch, async () => false)).toBe('paused')
    expect(f).not.toHaveBeenCalled()
  })

  it('a failed call, a throw or a reply with no position is unavailable', async () => {
    expect(await refreshFromGoogle('g', 'K', detailsFetch({}, false) as unknown as typeof fetch, yes)).toBe('unavailable')
    const boom = vi.fn(async () => { throw new Error('network') })
    expect(await refreshFromGoogle('g', 'K', boom as unknown as typeof fetch, yes)).toBe('unavailable')
    expect(await refreshFromGoogle('g', 'K', detailsFetch(details({ location: undefined })) as unknown as typeof fetch, yes)).toBe('unavailable')
  })

  it('gives up after 6 seconds, even when the body never arrives', async () => {
    vi.useFakeTimers()
    try {
      const hang = vi.fn(() => new Promise<Response>(() => {}))
      const p = refreshFromGoogle('g', 'K', hang as unknown as typeof fetch, yes)
      await vi.advanceTimersByTimeAsync(6001)
      expect(await p).toBe('unavailable')
      const slowBody = vi.fn(async () => ({ ok: true, status: 200, json: () => new Promise(() => {}) }) as unknown as Response)
      const p2 = refreshFromGoogle('g', 'K', slowBody as unknown as typeof fetch, yes)
      await vi.advanceTimersByTimeAsync(6001)
      expect(await p2).toBe('unavailable')
    } finally {
      vi.useRealTimers()
    }
  })
})
