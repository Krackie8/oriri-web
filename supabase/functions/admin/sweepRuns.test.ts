import { describe, expect, it, vi } from 'vitest'
import { Hono } from 'hono'
import { sweepAuth } from './sweepAuth'
import { SOURCE_NAMES } from '../../../src/app/admin/catalogueView'
import { ENABLED_SOURCE_HOSTS, SHARED_HOSTS, SOURCE_KEYS, isSharedHost } from './sweepSources'
import {
  DUE_SQL, FINISH_RUN_SQL,
  areaCountsFrom, domainOf, dueFrom, finishParams, finishSweepRun, getAreas, getDue, isKnown, knownFrom,
  normaliseName, openSweepRun, runStatus, sweepKnown, type RunFinish, type SweepRunsDeps,
} from './sweepRuns'
import { createAdminApp, type AdminDeps } from './app'

const RUN = '11111111-1111-4111-8111-111111111111'
const counts = { found: 3, changed: 1, closed: 0, held: 2, failed: 0 }
// An older task's body: no counts.trusted (parseFinish stores 0 for it).
const finish: RunFinish = { counts: counts as RunFinish['counts'], sources: { wellbeingvoice: 'ok', timeout: 'skipped' }, reads: 12 }

const mkDeps = (over: Partial<SweepRunsDeps> = {}): SweepRunsDeps => ({
  openRun: vi.fn(async () => RUN),
  finishRun: vi.fn(async () => 'finished' as const),
  areaCounts: vi.fn(async () => [{ area: 'Al Barsha', members: 2 }]),
  known: vi.fn(async (c) => c.map(() => false)),
  due: vi.fn(async () => []),
  ...over,
})

const build = (runs: SweepRunsDeps, token: string | null = 'tok') => {
  const app = new Hono()
  app.post('/runs', (c) => sweepAuth(c, token) ?? openSweepRun(c, runs))
  app.post('/runs/:runId/finish', (c) => sweepAuth(c, token) ?? finishSweepRun(c, runs))
  app.get('/areas', (c) => sweepAuth(c, token) ?? getAreas(c, runs))
  app.post('/known', (c) => sweepAuth(c, token) ?? sweepKnown(c, runs))
  app.get('/due', (c) => sweepAuth(c, token) ?? getDue(c, runs))
  return app
}
const call = (app: Hono, method: string, path: string, body?: unknown) =>
  app.request(path, {
    method,
    headers: { Authorization: 'Bearer tok', 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })

describe('runStatus', () => {
  it('is failed with an error, or when no source was read (none ok)', () => {
    expect(runStatus({ ...finish, error: 'boom' })).toBe('failed')
    expect(runStatus({ ...finish, sources: { google: 'failed', web: 'failed' } })).toBe('failed')
    expect(runStatus({ ...finish, sources: { google: 'skipped', web: 'skipped' } })).toBe('failed')
    expect(runStatus({ ...finish, sources: { google: 'skipped', web: 'failed' } })).toBe('failed')
  })
  it('is done when at least one source was read', () => {
    expect(runStatus(finish)).toBe('done')
    expect(runStatus({ ...finish, sources: { google: 'ok', a: 'skipped', b: 'skipped' } })).toBe('done')
    expect(runStatus({ ...finish, sources: { google: 'failed', web: 'ok' } })).toBe('done')
  })
  it('writes status failed into the statement params when all sources failed', () => {
    const p = finishParams(RUN, { ...finish, sources: { google: 'failed' } })
    expect(p[0]).toBe(RUN)
    expect(p[1]).toBe('failed')
    expect(JSON.parse(p[2] as string)).toEqual(counts)
    expect(JSON.parse(p[3] as string)).toEqual({ google: 'failed' })
    expect(p[4]).toBe(12)
    expect(p[5]).toBeNull()
  })
})

describe('POST /runs', () => {
  it('opens a run and returns its id', async () => {
    const deps = mkDeps()
    const res = await call(build(deps), 'POST', '/runs', { model: 'claude-x' })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ runId: RUN })
    expect(deps.openRun).toHaveBeenCalledWith('claude-x')
  })
  it('400 for a body that is not JSON', async () => {
    const deps = mkDeps()
    const res = await build(deps).request('/runs', { method: 'POST', headers: { Authorization: 'Bearer tok' }, body: 'x' })
    expect(res.status).toBe(400)
    expect(deps.openRun).not.toHaveBeenCalled()
  })
  it('400 without a usable model', async () => {
    const deps = mkDeps()
    for (const body of [{}, { model: '' }, { model: 5 }, { model: 'x'.repeat(101) }]) {
      expect((await call(build(deps), 'POST', '/runs', body)).status).toBe(400)
    }
    expect(deps.openRun).not.toHaveBeenCalled()
  })
})

describe('POST /runs/:runId/finish', () => {
  const path = `/runs/${RUN}/finish`
  it('passes the finish through; an old task that sends no trusted count is stored with 0', async () => {
    const deps = mkDeps()
    const res = await call(build(deps), 'POST', path, finish)
    expect(res.status).toBe(200)
    expect(deps.finishRun).toHaveBeenCalledWith(RUN, { ...finish, counts: { ...counts, trusted: 0 } })
  })
  it('stores counts.trusted when it is sent', async () => {
    const deps = mkDeps()
    expect((await call(build(deps), 'POST', path, { ...finish, counts: { ...counts, trusted: 3 } })).status).toBe(200)
    expect(deps.finishRun).toHaveBeenCalledWith(RUN, { ...finish, counts: { ...counts, trusted: 3 } })
    expect(JSON.parse(finishParams(RUN, { ...finish, counts: { ...counts, trusted: 3 } })[2] as string)).toEqual({ ...counts, trusted: 3 })
  })
  it('400 for a trusted count that is not a whole number, 0 or more', async () => {
    const deps = mkDeps()
    for (const bad of [1.5, -1, '3', null]) {
      expect((await call(build(deps), 'POST', path, { ...finish, counts: { ...counts, trusted: bad } })).status).toBe(400)
    }
    expect(deps.finishRun).not.toHaveBeenCalled()
  })
  it('accepts the queue source keys overture, ren and member', async () => {
    const deps = mkDeps()
    const res = await call(build(deps), 'POST', path, { ...finish, sources: { overture: 'ok', ren: 'ok', member: 'skipped' } })
    expect(res.status).toBe(200)
  })
  it('409 when the run is not running, 404 when there is no such run', async () => {
    expect((await call(build(mkDeps({ finishRun: async () => 'notRunning' })), 'POST', path, finish)).status).toBe(409)
    expect((await call(build(mkDeps({ finishRun: async () => 'notFound' })), 'POST', path, finish)).status).toBe(404)
    expect((await call(build(mkDeps()), 'POST', '/runs/nope/finish', finish)).status).toBe(404)
  })
  it('400 for a non-integer, negative or missing count', async () => {
    const deps = mkDeps()
    for (const bad of [1.5, -1, '3', null]) {
      expect((await call(build(deps), 'POST', path, { ...finish, counts: { ...counts, found: bad } })).status).toBe(400)
    }
    const { held: _h, ...partial } = counts
    expect((await call(build(deps), 'POST', path, { ...finish, counts: partial })).status).toBe(400)
    expect(deps.finishRun).not.toHaveBeenCalled()
  })
  it('400 for bad sources, reads or error', async () => {
    const deps = mkDeps()
    for (const bad of [{ sources: { google: 'meh' } }, { sources: 'ok' }, { reads: 1.2 }, { reads: -1 }, { error: 5 }, { error: 'x'.repeat(501) }]) {
      expect((await call(build(deps), 'POST', path, { ...finish, ...bad })).status).toBe(400)
    }
    expect(deps.finishRun).not.toHaveBeenCalled()
  })
  it('400 for a sources key that is not a source (the old README example key among them), with no dep call', async () => {
    const deps = mkDeps()
    for (const k of ['...', 'google', 'Timeout']) {
      const res = await call(build(deps), 'POST', path, { ...finish, sources: { ...finish.sources, [k]: 'skipped' } })
      expect(res.status, k).toBe(400)
      expect((await res.json() as { error: string }).error).toContain('not a source')
    }
    expect(deps.finishRun).not.toHaveBeenCalled()
  })
  it('accepts every one of the 24 source keys', async () => {
    const deps = mkDeps()
    const sources = Object.fromEntries(SOURCE_KEYS.map((k) => [k, k === 'wellbeingvoice' ? 'ok' : 'skipped']))
    expect((await call(build(deps), 'POST', path, { ...finish, sources })).status).toBe(200)
  })
  it('400 for empty sources, with no dep call', async () => {
    const deps = mkDeps()
    expect((await call(build(deps), 'POST', path, { ...finish, sources: {} })).status).toBe(400)
    expect(deps.finishRun).not.toHaveBeenCalled()
  })
  it('400 for a body that is not JSON', async () => {
    const res = await build(mkDeps()).request(path, { method: 'POST', headers: { Authorization: 'Bearer tok' }, body: 'x' })
    expect(res.status).toBe(400)
  })
})

describe('GET /areas', () => {
  it('returns area and members only', async () => {
    const res = await call(build(mkDeps()), 'GET', '/areas')
    expect(await res.json()).toEqual({ areas: [{ area: 'Al Barsha', members: 2 }] })
  })
  it('maps rows, numerics as numbers, dropping anything else', () => {
    expect(areaCountsFrom([{ area: 'DIFC', members: '3', id: 'secret' }, { area: null, members: 1 }])).toEqual([{ area: 'DIFC', members: 3 }])
  })
})

describe('POST /known', () => {
  it('400 with 201 candidates, 200 with 200', async () => {
    const deps = mkDeps()
    const many = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `P${i}` }))
    expect((await call(build(deps), 'POST', '/known', { candidates: many(201) })).status).toBe(400)
    expect(deps.known).not.toHaveBeenCalled()
    const ok = await call(build(deps), 'POST', '/known', { candidates: many(200) })
    expect(ok.status).toBe(200)
    expect((await ok.json()).known).toHaveLength(200)
  })
  it('400 for a malformed candidate', async () => {
    const deps = mkDeps()
    for (const candidates of [[{}], [{ name: '' }], [{ name: 'A', website: 5 }], 'x', [null]]) {
      expect((await call(build(deps), 'POST', '/known', { candidates })).status).toBe(400)
    }
  })
})

describe('known matching', () => {
  const rows = [{ name: 'Studio One Dubai', website: 'https://www.StudioOne.ae/classes?x=1' }, { name: 'Café Calm!', website: null }]
  it('normalises names: case, punctuation, the word dubai, spaces', () => {
    expect(normaliseName('  The  Yoga-House, DUBAI ')).toBe('the yogahouse')
    expect(normaliseName('Dubaiwala Spa')).toBe('dubaiwala spa')
    expect(normaliseName('Dubai')).toBe('')
  })
  it('takes the host without www, lowercased', () => {
    expect(domainOf('https://WWW.Studio.ae/a')).toBe('studio.ae')
    expect(domainOf('studio.ae/a')).toBe('studio.ae')
    expect(domainOf('not a url ::')).toBeNull()
    expect(domainOf(undefined)).toBeNull()
  })
  it('matches by domain or by name', () => {
    expect(isKnown({ name: 'Whatever', website: 'http://studioone.ae' }, rows)).toBe(true)
    expect(isKnown({ name: 'studio one' }, rows)).toBe(true)
    expect(isKnown({ name: 'CAFÉ CALM' }, rows)).toBe(true)
    expect(isKnown({ name: 'Other', website: 'https://other.ae' }, rows)).toBe(false)
  })
  it('never matches on an empty name', () => {
    expect(isKnown({ name: 'Dubai' }, [{ name: 'Dubai', website: null }])).toBe(false)
  })
  it('two different venues on instagram.com are not known through each other; a matching name still is', () => {
    const insta = [{ name: 'Calm Yoga Studio', website: 'https://www.instagram.com/calmyoga' }]
    expect(isKnown({ name: 'Bright Reformer', website: 'https://instagram.com/brightreformer' }, insta)).toBe(false)
    expect(isKnown({ name: 'Bright Reformer', website: 'https://www.instagram.com/calmyoga' }, insta)).toBe(false)
    expect(isKnown({ name: 'Calm Yoga Studio, Dubai', website: 'https://instagram.com/somethingelse' }, insta)).toBe(true)
  })
  it('ignores every shared host and its subdomains, on either side; an own domain still matches', () => {
    const shared = ['https://linktr.ee/a', 'https://m.facebook.com/a', 'https://maps.app.goo.gl/x', 'https://maps.google.com/?cid=1', 'https://wa.me/9715',
      'https://www.fresha.com/a/b', 'https://book.booksy.com/a', 'https://www.treatwell.ae/place/a', 'https://treatwell.com/a', 'https://bit.ly/x',
      'https://www.tiktok.com/@a', 'https://thewellbeingvoice.com/directory/a', 'https://shop.thewellbeingvoice.com/a']
    for (const w of shared) {
      expect(isKnown({ name: 'Other Place', website: w }, [{ name: 'A Place', website: w }]), w).toBe(false)
    }
    expect(isKnown({ name: 'Other Place', website: 'https://calm.ae/x' }, [{ name: 'A Place', website: 'https://www.calm.ae' }])).toBe(true)
    expect(isKnown({ name: 'Other Place', website: 'https://notinstagram.com/a' }, [{ name: 'A Place', website: 'https://notinstagram.com/b' }])).toBe(true)
  })
  it('the shared hosts are the agreed list plus every enabled listing host', () => {
    for (const h of ['instagram.com', 'facebook.com', 'linktr.ee', 'tiktok.com', 'wa.me', 'google.com', 'goo.gl', 'bit.ly', 'fresha.com', 'booksy.com', 'treatwell.ae', 'treatwell.com']) {
      expect(SHARED_HOSTS, h).toContain(h)
    }
    for (const h of Object.values(ENABLED_SOURCE_HOSTS).flat()) expect(isSharedHost(h), h).toBe(true)
    expect(isSharedHost('notinstagram.com')).toBe(false)
  })
  it('knownFrom answers in order', () => {
    expect(knownFrom([{ name: 'studio one' }, { name: 'zzz' }], rows)).toEqual([true, false])
  })
})

describe('GET /due', () => {
  it('defaults and caps the limit', async () => {
    const deps = mkDeps()
    await call(build(deps), 'GET', '/due')
    expect(deps.due).toHaveBeenLastCalledWith(100)
    await call(build(deps), 'GET', '/due?limit=25')
    expect(deps.due).toHaveBeenLastCalledWith(25)
  })
  it('400 above 100 or for rubbish', async () => {
    const deps = mkDeps()
    for (const q of ['101', '0', '-3', 'abc', '2.5']) expect((await call(build(deps), 'GET', `/due?limit=${q}`)).status).toBe(400)
  })
  it('maps rows', () => {
    expect(dueFrom([{ placeId: RUN, name: 'A', website: null, activities: [{ itemId: RUN, slug: null, priceSource: null }] }]))
      .toEqual([{ placeId: RUN, name: 'A', website: null, activities: [{ itemId: RUN, slug: '', priceSource: null }] }])
  })
})

describe('the door in the real app', () => {
  const sweepDeps = (token: string | null) => {
    const runs = mkDeps()
    const catalogueRead = { review: vi.fn(async () => null), placeCard: vi.fn(), latestRun: vi.fn() }
    const deps = {
      isAdmin: async () => true,
      userFromToken: async (t: string | undefined) => (t === 'admin-token' ? { id: 'a', email: 'a@x', signedInAt: null } : null),
      signInLink: {}, overview: {}, me: {}, members: {}, team: {}, events: {},
      catalogue: {}, catalogueRead, placesLive: {}, sweep: { token, runs },
    } as unknown as AdminDeps
    return { app: createAdminApp(deps), runs, catalogueRead }
  }
  const req = (app: Hono, method: string, path: string, auth?: string, body?: unknown) =>
    app.request(path, { method, headers: { ...(auth ? { Authorization: auth } : {}), 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })
  const routes: [string, string, unknown?][] = [
    ['POST', '/admin/sweep/runs', { model: 'm' }],
    ['POST', `/admin/sweep/runs/${RUN}/finish`, finish],
    ['GET', '/admin/sweep/areas'],
    ['POST', '/admin/sweep/known', { candidates: [] }],
    ['GET', '/admin/sweep/due'],
  ]
  it('401 without a token, with a wrong one, and with an admin JWT', async () => {
    const { app, runs } = sweepDeps('tok')
    for (const [m, p, b] of routes) {
      expect((await req(app, m, p, undefined, b)).status).toBe(401)
      expect((await req(app, m, p, 'Bearer wrong', b)).status).toBe(401)
      expect((await req(app, m, p, 'Bearer admin-token', b)).status).toBe(401)
    }
    for (const fn of Object.values(runs)) expect(fn).not.toHaveBeenCalled()
  })
  it('503 for every sweep route when no token is set', async () => {
    const { app } = sweepDeps(null)
    for (const [m, p, b] of routes) expect((await req(app, m, p, 'Bearer tok', b)).status).toBe(503)
  })
  it('works with the right token', async () => {
    const { app } = sweepDeps('tok')
    for (const [m, p, b] of routes) expect((await req(app, m, p, 'Bearer tok', b)).status).toBe(200)
  })
  it('the sweep token opens no admin route', async () => {
    const { app, catalogueRead } = sweepDeps('tok')
    expect((await req(app, 'GET', '/admin/catalogue/review', 'Bearer tok')).status).toBe(401)
    expect(catalogueRead.review).not.toHaveBeenCalled()
  })
})

describe('the source keys', () => {
  it('the door keys are exactly the site SOURCE_NAMES keys', () => {
    expect([...SOURCE_KEYS].sort()).toEqual(Object.keys(SOURCE_NAMES).sort())
  })
  it('every enabled source host is keyed by a SOURCE_NAMES key', () => {
    const names = Object.keys(SOURCE_NAMES)
    for (const k of Object.keys(ENABLED_SOURCE_HOSTS)) expect(names, k).toContain(k)
  })
})

describe('DUE_SQL', () => {
  it('lists approved places from Google, Overture and by hand (R16)', () => {
    expect(DUE_SQL).toContain("p.status = 'approved' and p.source in ('google', 'overture', 'manual')")
    expect(DUE_SQL).not.toMatch(/\$\d+::jsonb/)
  })
  it('a due list holds an Overture place', async () => {
    const overture = { placeId: 'p-ov', name: 'Calm Yoga', website: 'https://calmyoga.ae', activities: [{ itemId: 'i1', slug: 'yoga', priceSource: 'https://calmyoga.ae/p' }] }
    expect(dueFrom([overture])).toEqual([overture])
    const deps = mkDeps({ due: vi.fn(async () => dueFrom([overture])) })
    const res = await call(build(deps), 'GET', '/due')
    expect(await res.json()).toEqual({ places: [overture] })
  })
})

describe('FINISH_RUN_SQL', () => {
  it('takes counts and sources as JSON text through ::text::jsonb (postgres.js would double-encode a string typed jsonb)', () => {
    expect(FINISH_RUN_SQL).not.toMatch(/\$\d+::jsonb/)
    expect(FINISH_RUN_SQL).toContain('$3::text::jsonb')
    expect(FINISH_RUN_SQL).toContain('$4::text::jsonb')
  })
})
