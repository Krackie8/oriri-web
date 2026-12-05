import { describe, expect, it, vi } from 'vitest'
import { createAdminApp, type AdminDeps } from './app'
import { PRICE_ORDER } from './catalogue'
import { REFRESH_APPLY_SQL, REFRESH_PRECHECK_SQL, parseRefresh, refreshPrecheckFrom, refreshWriteFrom, type RefreshPrecheck, type SweepRefreshDeps } from './sweepRefresh'

const RUN = '11111111-1111-4111-8111-111111111111'
const PLACE = '22222222-2222-4222-8222-222222222222'

const pre = (over: Partial<RefreshPrecheck> = {}): RefreshPrecheck => ({
  open: true,
  place: { status: 'approved', source: 'google', sourceId: 'ChIJabc' },
  slugs: ['yoga', 'sauna'],
  ...over,
})
const detailsOk = (over: Record<string, unknown> = {}) =>
  ({ ok: true, status: 200, json: async () => ({ location: { latitude: 25.08, longitude: 55.14 }, regularOpeningHours: { weekdayDescriptions: ['Mon'] }, businessStatus: 'OPERATIONAL', ...over }) }) as unknown as Response

function mkDeps(over: Partial<SweepRefreshDeps> = {}, response: () => Promise<Response> = async () => detailsOk()) {
  const fetch = vi.fn(response)
  const reserve = vi.fn(async () => true)
  const deps = {
    precheck: vi.fn(async () => pre()),
    apply: vi.fn(async () => ({ changed: 2, closed: false })),
    google: { key: 'KEY', fetch: fetch as unknown as typeof globalThis.fetch, reserve },
    ...over,
  } as SweepRefreshDeps
  return { deps, fetch, reserve }
}

const body = (over: Record<string, unknown> = {}) => ({
  runId: RUN, placeId: PLACE,
  prices: [{ slug: 'yoga', priceMinAed: 90, priceMaxAed: 130, durationMin: 60 }],
  ...over,
})
const post = (deps: SweepRefreshDeps, b: unknown, token = 'tok') =>
  createAdminApp({ sweep: { token: 'tok', runs: {}, finds: {}, refresh: deps } } as unknown as AdminDeps).request('/admin/sweep/refresh', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: typeof b === 'string' ? b : JSON.stringify(b),
  })
const result = async (res: Response) => (await res.json() as { result: unknown }).result

describe('POST /admin/sweep/refresh', () => {
  it('needs the sweep token', async () => {
    const { deps, fetch, reserve } = mkDeps()
    expect((await post(deps, body(), 'wrong')).status).toBe(401)
    expect(deps.precheck).not.toHaveBeenCalled()
    expect(reserve).not.toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
  })

  it("reads Google for closed only, writes it with the prices, and answers changed and closed: no Google position or hours", async () => {
    const { deps, fetch, reserve } = mkDeps()
    const res = await post(deps, body())
    expect(res.status).toBe(200)
    expect(await result(res)).toEqual({ changed: 2, closed: false })
    expect(reserve).toHaveBeenCalledWith('refresh', 1, 800)
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(deps.precheck).toHaveBeenCalledWith(RUN, PLACE)
    expect(deps.apply).toHaveBeenCalledWith({
      runId: RUN, placeId: PLACE, closed: false,
      prices: [{ slug: 'yoga', priceMinAed: 90, priceMaxAed: 130, durationMin: 60 }],
    })
    const w = (deps.apply as ReturnType<typeof vi.fn>).mock.calls[0][0]
    expect(w).not.toHaveProperty('lat')
    expect(w).not.toHaveProperty('lng')
    expect(w).not.toHaveProperty('openingHours')
  })

  it("the venue site's hours from the body are written as siteHours, cleaned", async () => {
    const { deps } = mkDeps()
    const week = ['Monday: 7 AM - 9 PM']
    await post(deps, body({ openingHours: { weekdayDescriptions: week, openNow: true } }))
    expect(deps.apply).toHaveBeenCalledWith(expect.objectContaining({ siteHours: { weekdayDescriptions: week } }))
    const other = mkDeps()
    await post(other.deps, body({ openingHours: { mon: '7-9' } }))
    expect((other.deps.apply as ReturnType<typeof vi.fn>).mock.calls[0][0]).not.toHaveProperty('siteHours')
  })

  it('prices are optional: a refresh of Google facts alone', async () => {
    const { deps } = mkDeps()
    expect(await result(await post(deps, { runId: RUN, placeId: PLACE }))).toEqual({ changed: 2, closed: false })
    expect(deps.apply).toHaveBeenCalledWith(expect.objectContaining({ prices: [] }))
  })

  it('a permanently closed place says so', async () => {
    const { deps } = mkDeps({ apply: vi.fn(async () => ({ changed: 1, closed: true })) }, async () => detailsOk({ businessStatus: 'CLOSED_PERMANENTLY' }))
    expect(await result(await post(deps, body({ prices: undefined })))).toEqual({ changed: 1, closed: true })
    expect(deps.apply).toHaveBeenCalledWith(expect.objectContaining({ closed: true }))
  })

  it('a closed or missing run is runNotOpen and never spends a Google call', async () => {
    const { deps, fetch, reserve } = mkDeps({ precheck: vi.fn(async () => pre({ open: false })) })
    expect(await result(await post(deps, body()))).toEqual({ refused: 'runNotOpen' })
    expect(reserve).not.toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
    expect(deps.apply).not.toHaveBeenCalled()
  })

  it.each([
    ['a place that does not exist', null],
    ['a pending place', { status: 'pending', source: 'google', sourceId: 'g' }],
    ['a rejected place', { status: 'rejected', source: 'google', sourceId: 'g' }],
    ['a closed place', { status: 'closed', source: 'google', sourceId: 'g' }],
  ])('%s is notApproved, with no Google call and no write', async (_what, place) => {
    const { deps, fetch, reserve } = mkDeps({ precheck: vi.fn(async () => pre({ place })) })
    expect(await result(await post(deps, body()))).toMatchObject({ refused: 'notApproved' })
    expect(reserve).not.toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
    expect(deps.apply).not.toHaveBeenCalled()
  })

  it.each(['manual', 'overture'])('an approved %s place is refreshed with no Google fetch, no reservation and no key: prices and siteHours, closed false (R16)', async (source) => {
    const { deps, fetch, reserve } = mkDeps({ precheck: vi.fn(async () => pre({ place: { status: 'approved', source, sourceId: 'm1' } })) })
    deps.google.key = null
    const week = ['Monday: 7 AM - 9 PM']
    const res = await post(deps, body({ openingHours: { weekdayDescriptions: week } }))
    expect(res.status).toBe(200)
    expect(await result(res)).toEqual({ changed: 2, closed: false })
    expect(fetch).not.toHaveBeenCalled()
    expect(reserve).not.toHaveBeenCalled()
    expect(deps.apply).toHaveBeenCalledWith({
      runId: RUN, placeId: PLACE, closed: false, siteHours: { weekdayDescriptions: week },
      prices: [{ slug: 'yoga', priceMinAed: 90, priceMaxAed: 130, durationMin: 60 }],
    })
  })

  it('a Google place still calls Google with the mask businessStatus', async () => {
    const { deps, fetch, reserve } = mkDeps()
    await post(deps, body())
    expect(reserve).toHaveBeenCalledWith('refresh', 1, 800)
    const init = (fetch.mock.calls[0] as unknown as [string, RequestInit & { headers: Record<string, string> }])[1]
    expect(init.headers['X-Goog-FieldMask']).toBe('businessStatus')
  })

  it.each(['', '   '])('an empty source id (%j) is invalid before the key check and any reservation', async (sourceId) => {
    const { deps, fetch, reserve } = mkDeps({ precheck: vi.fn(async () => pre({ place: { status: 'approved', source: 'google', sourceId } })) })
    deps.google.key = null
    const res = await post(deps, body())
    expect(res.status).toBe(200)
    expect(await result(res)).toMatchObject({ refused: 'invalid' })
    expect(reserve).not.toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
  })

  it("Google's position is never looked at: a place Google puts outside Dubai is still refreshed", async () => {
    const { deps } = mkDeps({}, async () => detailsOk({ location: { latitude: 24.45, longitude: 54.38 } }))
    expect(await result(await post(deps, body()))).toEqual({ changed: 2, closed: false })
    expect(deps.apply).toHaveBeenCalledTimes(1)
  })

  it('a price for an activity the place does not have approved is refused (unknownActivity), before Google', async () => {
    const { deps, fetch, reserve } = mkDeps()
    const b = body({ prices: [{ slug: 'yoga', priceMinAed: 90, priceMaxAed: 130 }, { slug: 'nosuch', priceMinAed: 1, priceMaxAed: 2 }] })
    expect(await result(await post(deps, b))).toEqual({ refused: 'unknownActivity', problem: 'nosuch is not an approved activity of this place' })
    expect(reserve).not.toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
    expect(deps.apply).not.toHaveBeenCalled()
  })

  it('a refused reservation is paused: no fetch, nothing written', async () => {
    const { deps, fetch, reserve } = mkDeps()
    reserve.mockResolvedValue(false)
    expect(await result(await post(deps, body()))).toMatchObject({ refused: 'paused' })
    expect(fetch).not.toHaveBeenCalled()
    expect(deps.apply).not.toHaveBeenCalled()
  })

  it('no Google key is a 502 and spends nothing', async () => {
    const { deps, fetch, reserve } = mkDeps()
    deps.google.key = null
    expect((await post(deps, body())).status).toBe(502)
    expect(reserve).not.toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
    expect(deps.apply).not.toHaveBeenCalled()
  })

  it('Google not reachable is a 502 and nothing is written', async () => {
    const { deps } = mkDeps({}, async () => ({ ok: false, status: 500, json: async () => ({}) }) as unknown as Response)
    const res = await post(deps, body())
    expect(res.status).toBe(502)
    expect(await res.json()).toEqual({ error: 'Google could not be reached' })
    expect(deps.apply).not.toHaveBeenCalled()
  })

  it('a run that closes, or a place that stops being approved, between the check and the write is refused', async () => {
    const a = mkDeps({ apply: vi.fn(async () => 'runNotOpen' as const) })
    expect(await result(await post(a.deps, body()))).toEqual({ refused: 'runNotOpen' })
    const b = mkDeps({ apply: vi.fn(async () => 'notApproved' as const) })
    expect(await result(await post(b.deps, body()))).toMatchObject({ refused: 'notApproved' })
  })

  it('a failed write is a 500 with no detail', async () => {
    const { deps } = mkDeps({ apply: vi.fn(async () => { throw new Error('secret db detail') }) })
    const res = await post(deps, body())
    expect(res.status).toBe(500)
    expect(JSON.stringify(await res.json())).not.toContain('secret')
  })

  it.each([
    ['not JSON', 'nope'],
    ['no runId', body({ runId: undefined })],
    ['a runId that is not an id', body({ runId: 'x' })],
    ['a placeId that is not an id', body({ placeId: 'x' })],
    ['prices not a list', body({ prices: 'cheap' })],
    ['more than 10 prices', body({ prices: Array.from({ length: 11 }, (_, i) => ({ slug: `s${i}`, priceMinAed: 1, priceMaxAed: 2 })) })],
    ['a price with min over max', body({ prices: [{ slug: 'yoga', priceMinAed: 200, priceMaxAed: 100 }] })],
    ['a price over 5000', body({ prices: [{ slug: 'yoga', priceMinAed: 1, priceMaxAed: 5001 }] })],
    ['a negative price', body({ prices: [{ slug: 'yoga', priceMinAed: -1, priceMaxAed: 5 }] })],
    ['a price with no max', body({ prices: [{ slug: 'yoga', priceMinAed: 1 }] })],
    ['a duration of 0', body({ prices: [{ slug: 'yoga', priceMinAed: 1, priceMaxAed: 2, durationMin: 0 }] })],
    ['the same slug twice', body({ prices: [{ slug: 'yoga', priceMinAed: 1, priceMaxAed: 2 }, { slug: 'yoga', priceMinAed: 1, priceMaxAed: 2 }] })],
  ])('%s is invalid and touches nothing', async (_what, b) => {
    const { deps, fetch, reserve } = mkDeps()
    expect(await result(await post(deps, b))).toMatchObject({ refused: 'invalid' })
    expect(deps.precheck).not.toHaveBeenCalled()
    expect(reserve).not.toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('a price with min over max says the live words', () => {
    expect(parseRefresh(body({ prices: [{ slug: 'yoga', priceMinAed: 200, priceMaxAed: 100 }] }))).toBe(PRICE_ORDER)
  })
})

describe('refresh SQL and row readers', () => {
  it('binds the write as text then jsonb (postgres.js would double-encode a bare jsonb param)', () => {
    expect(REFRESH_APPLY_SQL).toContain('$1::text::jsonb')
    expect(REFRESH_APPLY_SQL).not.toMatch(/\$\d+::jsonb/)
    expect(REFRESH_PRECHECK_SQL).not.toMatch(/\$\d+::jsonb/)
  })
  it('reads the precheck row', () => {
    expect(refreshPrecheckFrom({ open: true, place: { status: 'approved', source: 'google', sourceId: 'g' }, slugs: ['yoga'] }))
      .toEqual({ open: true, place: { status: 'approved', source: 'google', sourceId: 'g' }, slugs: ['yoga'] })
    expect(refreshPrecheckFrom({ open: true, place: { status: 'approved', source: 'google', sourceId: null }, slugs: [] }).place?.sourceId).toBe('')
    expect(refreshPrecheckFrom(null)).toEqual({ open: false, place: null, slugs: [] })
  })
  it('reads the write result, and refuses an answer it does not know', () => {
    expect(refreshWriteFrom({ changed: 3, closed: true })).toEqual({ changed: 3, closed: true })
    expect(refreshWriteFrom({ refused: 'runNotOpen' })).toBe('runNotOpen')
    expect(refreshWriteFrom({ refused: 'notApproved' })).toBe('notApproved')
    expect(() => refreshWriteFrom(null)).toThrow()
    expect(() => refreshWriteFrom({ refused: 'weird' })).toThrow()
  })
})
