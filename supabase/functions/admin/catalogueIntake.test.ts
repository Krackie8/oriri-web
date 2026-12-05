import { describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { createAdminApp, type AdminDeps } from './app'
import {
  INTAKE_AREAS, REFUSED_HOSTS, SLUGS_SQL, cleanDays, cleanIntake, cleanRemove, countsFrom, recentFrom, slugsFrom, trustedFrom,
  type CatalogueIntakeDeps,
} from './catalogueIntake'
import { REJECT_REASONS } from './catalogue'
import { HOME_AREAS } from '../server/join'

const REN = { id: 'ren-1', email: 'ren@example.test', signedInAt: null }
const PLACE = '11111111-1111-4111-8111-111111111111'

function harness() {
  const intake: CatalogueIntakeDeps = {
    add: vi.fn(async () => 'queued' as const),
    trusted: vi.fn(async () => [{ placeId: PLACE, name: 'A', area: 'Business Bay', slug: 'yoga', priceMinAed: 80, priceMaxAed: 120, approvedAt: 't' }]),
    remove: vi.fn(async () => 'removed' as const),
    counts: vi.fn(async () => [{ route: 'ren', state: 'queued', n: 2 }]),
    recent: vi.fn(async () => [{ intakeId: PLACE, route: 'ren', name: null, website: 'https://a.test', state: 'queued', outcome: null, createdAt: 't' }]),
    slugs: vi.fn(async () => [{ slug: 'yoga', on: true, removed30d: 1, trusted30d: 4 }]),
    setSlug: vi.fn(async () => true),
  }
  const app = createAdminApp({
    isAdmin: async (id: string) => id === REN.id,
    userFromToken: async (t: string | undefined) => (t === 'ren' ? REN : null),
    catalogueIntake: intake,
  } as unknown as AdminDeps)
  const call = (method: string, path: string, body?: unknown, token: string | null = 'ren') =>
    app.request(path, {
      method,
      headers: { 'content-type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  return { intake, call }
}

describe('the routes', () => {
  it('POST intake queues a link', async () => {
    const h = harness()
    const res = await h.call('POST', '/admin/catalogue/intake', { website: 'https://www.lotusyoga.test/classes', area: 'Business Bay', note: ' lovely ' })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ result: 'queued' })
    expect(h.intake.add).toHaveBeenCalledWith('ren-1', 'https://www.lotusyoga.test/classes', 'Business Bay', 'lovely')
  })
  it('POST intake answers duplicate as it is, and accepts Dubai (other)', async () => {
    const h = harness()
    vi.mocked(h.intake.add).mockResolvedValueOnce('duplicate')
    const res = await h.call('POST', '/admin/catalogue/intake', { website: 'https://x.test', area: 'Dubai (other)' })
    expect(await res.json()).toEqual({ result: 'duplicate' })
    expect(h.intake.add).toHaveBeenCalledWith('ren-1', 'https://x.test', 'Dubai (other)', null)
  })
  it('POST intake refuses Instagram, other refused hosts and non-https with 400', async () => {
    const h = harness()
    for (const website of ['https://instagram.com/x', 'https://www.instagram.com/x', 'https://l.facebook.com/x', 'https://talabat.com/y', 'https://instagram.com./x', 'https://www.instagram.com../x',
      'https://fresha.com/a', 'http://lotus.test', 'lotus.test', 'javascript:alert(1)', 42]) {
      const res = await h.call('POST', '/admin/catalogue/intake', { website, area: 'Business Bay' })
      expect(res.status, String(website)).toBe(400)
    }
    expect(h.intake.add).not.toHaveBeenCalled()
  })
  it('POST intake refuses a Time Out Dubai link Ren pastes, with 400 (its terms forbid us)', async () => {
    const h = harness()
    for (const website of ['https://www.timeoutdubai.com/wellness/best-yoga', 'https://timeoutdubai.com/x', 'https://www.timeout.com/dubai/x']) {
      const res = await h.call('POST', '/admin/catalogue/intake', { website, area: 'Business Bay' })
      expect(res.status, website).toBe(400)
    }
    expect(h.intake.add).not.toHaveBeenCalled()
  })
  it('POST intake refuses IP-literal, localhost and dotless hosts with 400', async () => {
    const h = harness()
    for (const website of ['https://127.0.0.1/', 'https://10.0.0.1:8443/x', 'https://[::1]/', 'https://[2001:db8::1]/x', 'https://0x7f.1/',
      'https://localhost/', 'https://localhost./x', 'https://app.localhost/', 'https://studio/', 'https://studio./x']) {
      const res = await h.call('POST', '/admin/catalogue/intake', { website, area: 'Business Bay' })
      expect(res.status, website).toBe(400)
    }
    expect(h.intake.add).not.toHaveBeenCalled()
  })
  it('POST intake lower-cases the scheme before it reaches the database', async () => {
    const h = harness()
    const res = await h.call('POST', '/admin/catalogue/intake', { website: 'HTTPS://Lotus.test/Classes', area: 'Business Bay' })
    expect(res.status).toBe(200)
    expect(h.intake.add).toHaveBeenCalledWith('ren-1', 'https://Lotus.test/Classes', 'Business Bay', null)
  })
  it('POST intake does not refuse a host that only ends the same', async () => {
    const h = harness()
    const res = await h.call('POST', '/admin/catalogue/intake', { website: 'https://notinstagram.com', area: 'Business Bay' })
    expect(res.status).toBe(200)
  })
  it('POST intake refuses an unknown area, Somewhere else and a too-long note with 400', async () => {
    const h = harness()
    for (const body of [{ area: 'Mars' }, { area: 'Somewhere else' }, { area: '' }, {}, { area: 'Business Bay', note: 'x'.repeat(281) }]) {
      const res = await h.call('POST', '/admin/catalogue/intake', { website: 'https://a.test', ...body })
      expect(res.status).toBe(400)
    }
    expect(h.intake.add).not.toHaveBeenCalled()
  })
  it('GET trusted passes the days and lists places', async () => {
    const h = harness()
    const res = await h.call('GET', '/admin/catalogue/trusted?days=14')
    expect(res.status).toBe(200)
    expect((await res.json()).places[0]).toMatchObject({ placeId: PLACE, slug: 'yoga', priceMinAed: 80 })
    expect(h.intake.trusted).toHaveBeenCalledWith(14)
    await h.call('GET', '/admin/catalogue/trusted')
    expect(h.intake.trusted).toHaveBeenLastCalledWith(7)
    await h.call('GET', '/admin/catalogue/trusted?days=banana')
    expect(h.intake.trusted).toHaveBeenLastCalledWith(7)
  })
  it('POST remove takes a place out', async () => {
    const h = harness()
    const res = await h.call('POST', `/admin/catalogue/places/${PLACE}/remove`, { reason: 'closed', note: 'shut' })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ result: 'removed' })
    expect(h.intake.remove).toHaveBeenCalledWith('ren-1', PLACE, 'closed', 'shut')
  })
  it('POST remove refuses an unknown reason, bad_run and a missing one with 400, and a bad id with 404', async () => {
    const h = harness()
    for (const reason of ['nonsense', 'bad_run', undefined]) {
      expect((await h.call('POST', `/admin/catalogue/places/${PLACE}/remove`, { reason })).status).toBe(400)
    }
    expect((await h.call('POST', '/admin/catalogue/places/abc/remove', { reason: 'closed' })).status).toBe(404)
    expect(h.intake.remove).not.toHaveBeenCalled()
  })
  it('POST remove passes the other answers through', async () => {
    const h = harness()
    vi.mocked(h.intake.remove).mockResolvedValueOnce('notTrusted')
    const res = await h.call('POST', `/admin/catalogue/places/${PLACE}/remove`, { reason: 'closed' })
    expect(await res.json()).toEqual({ result: 'notTrusted' })
  })
  it('GET intake gives the counts and the recent rows', async () => {
    const h = harness()
    const res = await h.call('GET', '/admin/catalogue/intake')
    expect(res.status).toBe(200)
    const j = await res.json()
    expect(j.counts).toEqual([{ route: 'ren', state: 'queued', n: 2 }])
    expect(j.recent[0]).toMatchObject({ intakeId: PLACE, route: 'ren', website: 'https://a.test' })
  })
  it('GET trusted-slugs and POST a switch', async () => {
    const h = harness()
    const list = await h.call('GET', '/admin/catalogue/trusted-slugs')
    expect(await list.json()).toEqual({ slugs: [{ slug: 'yoga', on: true, removed30d: 1, trusted30d: 4 }] })
    const set = await h.call('POST', '/admin/catalogue/trusted-slugs/yoga', { on: false })
    expect(set.status).toBe(200)
    expect(await set.json()).toEqual({ ok: true })
    expect(h.intake.setSlug).toHaveBeenCalledWith('yoga', false)
  })
  it('POST a switch needs a boolean, and an unknown slug is 404', async () => {
    const h = harness()
    expect((await h.call('POST', '/admin/catalogue/trusted-slugs/yoga', { on: 'yes' })).status).toBe(400)
    expect(h.intake.setSlug).not.toHaveBeenCalled()
    vi.mocked(h.intake.setSlug).mockResolvedValueOnce(false)
    expect((await h.call('POST', '/admin/catalogue/trusted-slugs/nope', { on: true })).status).toBe(404)
  })
  it('a failing dep answers 500 with no detail', async () => {
    const h = harness()
    vi.mocked(h.intake.trusted).mockRejectedValueOnce(new Error('secret db detail'))
    const res = await h.call('GET', '/admin/catalogue/trusted')
    expect(res.status).toBe(500)
    expect(JSON.stringify(await res.json())).not.toContain('secret')
  })
  it('every route answers 401 without an admin', async () => {
    const h = harness()
    const routes: [string, string][] = [
      ['POST', '/admin/catalogue/intake'], ['GET', '/admin/catalogue/intake'], ['GET', '/admin/catalogue/trusted'],
      ['POST', `/admin/catalogue/places/${PLACE}/remove`], ['GET', '/admin/catalogue/trusted-slugs'],
      ['POST', '/admin/catalogue/trusted-slugs/yoga'],
    ]
    for (const [m, p] of routes) {
      const b = m === 'POST' ? {} : undefined
      expect((await h.call(m, p, b, null)).status, p).toBe(401)
      expect((await h.call(m, p, b, 'someone')).status, p).toBe(401)
    }
    for (const fn of Object.values(h.intake)) expect(fn).not.toHaveBeenCalled()
  })
})

describe('the lists', () => {
  it('REFUSED_HOSTS has the social, delivery and listing hosts', () => {
    for (const h of ['instagram.com', 'facebook.com', 'linktr.ee', 'tiktok.com', 'talabat.com', 'deliveroo.ae', 'careemnow.com', 'noon.com',
      'thewellbeingvoice.com', 'platinumlist.net', 'happening.ae', 'fresha.com']) expect(REFUSED_HOSTS).toContain(h)
  })
  it('REFUSED_HOSTS has every listing site in docs/sweep/sources.md and the common aggregators', () => {
    for (const h of ['timeoutdubai.com', 'timeout.com', 'squaremeal.ae', 'michelin.com', 'privilee.ae', 'bookretreats.com', 'beutics.com',
      'mindbodyonline.com', 'getfitdxb.com', 'visitdubai.com', 'dubainight.com', 'zomato.com', 'bookbeauty.com', 'reshape.ae',
      'tripadvisor.com', 'classpass.com', 'careem.com']) expect(REFUSED_HOSTS, h).toContain(h)
    // Bodify is one gym, the venue's own site, not a listing.
    expect(REFUSED_HOSTS).not.toContain('bodify.ae')
  })
  it('INTAKE_AREAS is the Home areas but Somewhere else, and Dubai (other)', () => {
    expect(INTAKE_AREAS).toEqual([...HOME_AREAS.filter((a) => a !== 'Somewhere else'), 'Dubai (other)'])
    expect(INTAKE_AREAS).not.toContain('Somewhere else')
  })
  it('the remove reasons are the reject reasons', () => {
    for (const r of REJECT_REASONS) expect(cleanRemove({ reason: r }).reason).toBe(r)
  })
})

describe('the rules and the mapping', () => {
  it('cleanIntake trims, and keeps an empty note as null', () => {
    expect(cleanIntake({ website: ' https://a.test ', area: 'Business Bay', note: '  ' })).toEqual({ website: 'https://a.test', area: 'Business Bay', note: null })
  })
  it('cleanDays keeps 1 to 90', () => {
    expect([cleanDays('1'), cleanDays('90'), cleanDays('0'), cleanDays('91'), cleanDays('-3'), cleanDays(undefined)]).toEqual([1, 90, 7, 7, 7, 7])
  })
  it('numerics and dates come out as numbers and strings', () => {
    const when = new Date('2026-12-01T00:00:00Z')
    expect(trustedFrom([{ place_id: PLACE, name: 'A', area: null, slug: 'yoga', price_min_aed: '80.00', price_max_aed: '120', approved_at: when }])[0])
      .toEqual({ placeId: PLACE, name: 'A', area: null, slug: 'yoga', priceMinAed: 80, priceMaxAed: 120, approvedAt: '2026-12-01T00:00:00.000Z' })
    expect(countsFrom([{ route: 'ren', state: 'queued', n: '3' }])).toEqual([{ route: 'ren', state: 'queued', n: 3 }])
    expect(recentFrom([{ id: PLACE, route: 'member', name: null, website: 'https://a.test', state: 'done', outcome: 'known', created_at: when }])[0])
      .toMatchObject({ intakeId: PLACE, outcome: 'known', createdAt: '2026-12-01T00:00:00.000Z' })
    expect(slugsFrom([{ slug: 'yoga', title: 'Yoga class', on: false, removed30d: '1', trusted30d: '2' }]))
      .toEqual([{ slug: 'yoga', title: 'Yoga class', on: false, removed30d: 1, trusted30d: 2 }])
    expect(slugsFrom([{ slug: 'spaday', title: null, on: true, removed30d: 0, trusted30d: 0 }])[0].title).toBeNull()
  })
  it("the switches read each activity's name from the Catalogue", () => {
    expect(SLUGS_SQL).toMatch(/ci\.title as title/)
    expect(SLUGS_SQL).toMatch(/left join bestie\.catalogue_items ci on ci\.slug = ts\.slug/)
  })
  it('the SQL reads the area names it expects from the Home list file', () => {
    expect(readFileSync(new URL('../server/join.ts', import.meta.url), 'utf8')).toContain('HOME_AREAS')
  })
})
