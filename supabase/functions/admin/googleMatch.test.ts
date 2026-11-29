import { describe, expect, it, vi } from 'vitest'
import { matchPlace, sharedWords } from './googleMatch'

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
