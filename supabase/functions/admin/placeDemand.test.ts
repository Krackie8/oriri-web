import { describe, expect, it, vi } from 'vitest'
import { Hono } from 'hono'
import { createAdminApp, type AdminDeps } from './app'
import { DEMAND_SQL, K_MIN, STALE_DAYS, STALE_SQL, demandFrom, getDemand, getStalePrices, staleFrom, type PlaceDemandDeps } from './placeDemand'

const cell = (members: number) => ({ week_start: '2026-12-14', activity: 'Reformer pilates', area: 'JLT', shown: '9', taps: '4', went: '2', members: String(members) })

describe('demandFrom', () => {
  it('a cell with 4 Members is hidden, 5 is shown', () => {
    const [four, five] = demandFrom([cell(4), cell(5)])
    expect(four).toEqual({ weekStart: '2026-12-14', activity: 'Reformer pilates', area: 'JLT', shown: null, taps: null, went: null, members: null })
    expect(five).toEqual({ weekStart: '2026-12-14', activity: 'Reformer pilates', area: 'JLT', shown: 9, taps: 4, went: 2, members: 5 })
  })
  it('the floor is 5 and nothing leaks when a cell has no Members at all', () => {
    expect(K_MIN).toBe(5)
    expect(demandFrom([cell(0)])[0]).toMatchObject({ shown: null, taps: null, went: null, members: null })
    expect(demandFrom(null)).toEqual([])
  })
  it('counts only kept place Suggestions, live Completions that named a place, and every tap', () => {
    expect(DEMAND_SQL).toContain('place_scope is not null')
    expect(DEMAND_SQL).toContain("outcome in ('shown', 'accepted', 'completed')")
    expect(DEMAND_SQL).toContain('c.undone_at is null')
    expect(DEMAND_SQL).toContain('c.went_place_id is not null or c.went_elsewhere')
    expect(DEMAND_SQL).toContain("count(distinct (t.suggestion_id, coalesce(t.place_id::text, 'search')))")
    expect(DEMAND_SQL).not.toContain('select count(*) from bestie.place_taps')
    expect(DEMAND_SQL).toContain('count(distinct member_id)')
    expect(DEMAND_SQL).toContain("'Asia/Dubai'")
  })
})

describe('staleFrom', () => {
  it('stale lists only approved activities over 45 days, oldest first', () => {
    expect(STALE_DAYS).toBe(45)
    expect(STALE_SQL).toContain("pa.status = 'approved'")
    expect(STALE_SQL).toContain("pl.status = 'approved'")
    expect(STALE_SQL).toContain("interval '45 days'")
    expect(STALE_SQL).toContain('order by pa.price_checked_at asc nulls first')
    expect(staleFrom([
      { place_id: 'p1', place_name: 'A', activity: 'Pottery', price_checked_at: null, days: null },
      { place_id: 'p2', place_name: 'B', activity: 'Yoga', price_checked_at: new Date('2026-10-01T00:00:00Z'), days: '82' },
    ])).toEqual([
      { placeId: 'p1', placeName: 'A', activity: 'Pottery', priceCheckedAt: null, days: null },
      { placeId: 'p2', placeName: 'B', activity: 'Yoga', priceCheckedAt: '2026-10-01T00:00:00.000Z', days: 82 },
    ])
  })
})

const deps = (over: Partial<PlaceDemandDeps> = {}): PlaceDemandDeps => ({ demand: vi.fn(async () => []), stale: vi.fn(async () => []), ...over })
const appWith = (d: PlaceDemandDeps) => {
  const app = new Hono()
  app.get('/demand', (c) => getDemand(c, d))
  app.get('/stale', (c) => getStalePrices(c, d))
  return app
}

describe('handlers', () => {
  it('weeks defaults to 4 and accepts 1 to 26', async () => {
    const d = deps()
    await appWith(d).request('/demand')
    await appWith(d).request('/demand?weeks=26')
    await appWith(d).request('/demand?weeks=1')
    expect((d.demand as ReturnType<typeof vi.fn>).mock.calls.map((c) => c[0])).toEqual([4, 26, 1])
  })
  it('anything else for weeks is 400 and asks nothing', async () => {
    const d = deps()
    for (const w of ['0', '27', '-1', '2.5', 'x', '', '1e1']) expect((await appWith(d).request(`/demand?weeks=${w}`)).status).toBe(400)
    expect(d.demand).not.toHaveBeenCalled()
  })
  it('answers { data } with the floor applied', async () => {
    const res = await appWith(deps({ demand: async () => [cell(4)] })).request('/demand')
    expect((await res.json()).data[0].shown).toBeNull()
  })
  it('a thrown dep is 500 with no detail', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const boom = async () => { throw new Error('secret') }
    for (const [path, d] of [['/demand', deps({ demand: boom })], ['/stale', deps({ stale: boom })]] as const) {
      const res = await appWith(d).request(path)
      expect(res.status).toBe(500)
      expect(await res.json()).toEqual({ problem: 'Something went wrong. Try again.' })
    }
    spy.mockRestore()
  })
})

describe('routes require admin', () => {
  const ADMIN = { id: 'admin-1', email: 'a@example.test', signedInAt: null }
  const build = () => {
    const placeDemand = { demand: vi.fn(async () => []), stale: vi.fn(async () => []) }
    const base = {
      isAdmin: async (id: string) => id === ADMIN.id,
      userFromToken: async (t: string) => (t === 'admin-token' ? ADMIN : t === 'member-token' ? { id: 'm', email: 'm@example.test', signedInAt: null } : null),
      placeDemand,
    }
    return { placeDemand, deps: base as unknown as AdminDeps }
  }
  const call = (d: AdminDeps, path: string, token?: string) =>
    createAdminApp(d).request(path, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
  for (const path of ['/admin/catalogue/demand', '/admin/catalogue/stale-prices']) {
    it(`GET ${path}: 401 with no token, 403 for a non-admin, 200 for an admin`, async () => {
      const b = build()
      expect((await call(b.deps, path)).status).toBe(401)
      expect((await call(b.deps, path, 'member-token')).status).toBe(403)
      expect(b.placeDemand.demand).not.toHaveBeenCalled()
      expect(b.placeDemand.stale).not.toHaveBeenCalled()
      const ok = await call(b.deps, path, 'admin-token')
      expect(ok.status).toBe(200)
      expect(await ok.json()).toEqual({ data: [] })
    })
  }
})
