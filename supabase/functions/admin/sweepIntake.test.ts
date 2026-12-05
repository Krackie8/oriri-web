import { describe, expect, it, vi } from 'vitest'
import { createAdminApp, type AdminDeps } from './app'
import { INTAKE_DROP_SQL, INTAKE_NEXT_SQL, INTAKE_UPSERT_SQL, intakeItemsFrom, type SweepIntakeDeps } from './sweepIntake'

const RUN = '11111111-1111-4111-8111-111111111111'
const ROW = '33333333-3333-4333-8333-333333333333'

const item = { intakeId: ROW, route: 'overture' as const, name: 'Calm Yoga', website: 'https://calmyoga.ae', area: 'Marina',
  overtureCategory: 'yoga_studio', pillar: null, note: null }

const mkDeps = (over: Partial<SweepIntakeDeps> = {}): SweepIntakeDeps => ({
  upsertOverture: vi.fn(async (places: unknown[]) => places.length),
  next: vi.fn(async () => [item]),
  drop: vi.fn(async () => 'dropped' as const),
  ...over,
})

const call = (deps: SweepIntakeDeps, method: string, path: string, body?: unknown, token = 'tok') =>
  createAdminApp({ sweep: { token: 'tok', runs: {}, finds: {}, refresh: {}, content: {}, intake: deps } } as unknown as AdminDeps).request(path, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  })

const place = (over: Record<string, unknown> = {}) => ({
  overtureId: 'ov-1', name: 'Calm Yoga', website: 'https://calmyoga.ae', lat: 25.08, lng: 55.14, category: 'yoga_studio', confidence: 0.82, ...over,
})

describe('POST /admin/sweep/intake', () => {
  it('needs the sweep token', async () => {
    const deps = mkDeps()
    expect((await call(deps, 'POST', '/admin/sweep/intake', { places: [place()] }, 'wrong')).status).toBe(401)
    expect(deps.upsertOverture).not.toHaveBeenCalled()
  })
  it('passes the places through and answers how many were inserted', async () => {
    const deps = mkDeps({ upsertOverture: vi.fn(async () => 1) })
    const res = await call(deps, 'POST', '/admin/sweep/intake', { places: [place(), place({ overtureId: 'ov-2', category: null, website: null })] })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ inserted: 1 })
    expect(deps.upsertOverture).toHaveBeenCalledWith([place(), place({ overtureId: 'ov-2', category: null, website: null })])
  })
  it('takes 500 places', async () => {
    const deps = mkDeps()
    const places = Array.from({ length: 500 }, (_, i) => place({ overtureId: `ov-${i}` }))
    expect((await call(deps, 'POST', '/admin/sweep/intake', { places })).status).toBe(200)
  })
  it('400 for 501 places, with no write', async () => {
    const deps = mkDeps()
    const places = Array.from({ length: 501 }, (_, i) => place({ overtureId: `ov-${i}` }))
    const res = await call(deps, 'POST', '/admin/sweep/intake', { places })
    expect(res.status).toBe(400)
    expect(deps.upsertOverture).not.toHaveBeenCalled()
  })
  it.each([
    ['not JSON', 'nope'],
    ['places not a list', { places: 'x' }],
    ['a place that is not an object', { places: [5] }],
    ['no overtureId', { places: [place({ overtureId: undefined })] }],
    ['a name that is a number', { places: [place({ name: 7 })] }],
    ['an empty name', { places: [place({ name: '' })] }],
    ['a lat that is text', { places: [place({ lat: '25' })] }],
    ['a lng out of range', { places: [place({ lng: 200 })] }],
    ['a website that is not a link', { places: [place({ website: 'calmyoga.ae' })] }],
    ['a confidence over 1', { places: [place({ confidence: 1.2 })] }],
    ['no confidence', { places: [place({ confidence: undefined })] }],
    ['a category that is a number', { places: [place({ category: 3 })] }],
  ])('400 for %s, with no write', async (_what, body) => {
    const deps = mkDeps()
    expect((await call(deps, 'POST', '/admin/sweep/intake', body)).status).toBe(400)
    expect(deps.upsertOverture).not.toHaveBeenCalled()
  })
  it('a failing write is a 500 with no detail', async () => {
    const deps = mkDeps({ upsertOverture: vi.fn(async () => { throw new Error('secret') }) })
    const res = await call(deps, 'POST', '/admin/sweep/intake', { places: [place()] })
    expect(res.status).toBe(500)
    expect(JSON.stringify(await res.json())).not.toContain('secret')
  })
})

describe('GET /admin/sweep/intake/next', () => {
  it('needs the sweep token', async () => {
    const deps = mkDeps()
    expect((await call(deps, 'GET', `/admin/sweep/intake/next?runId=${RUN}`, undefined, 'wrong')).status).toBe(401)
    expect(deps.next).not.toHaveBeenCalled()
  })
  it('takes 25 by default and sends the items, never a position', async () => {
    const deps = mkDeps()
    const res = await call(deps, 'GET', `/admin/sweep/intake/next?runId=${RUN}`)
    expect(res.status).toBe(200)
    const body = await res.json() as { items: unknown[] }
    expect(body).toEqual({ items: [item] })
    expect(deps.next).toHaveBeenCalledWith(RUN, 25)
  })
  it.each([1, 25])('takes a limit of %i', async (n) => {
    const deps = mkDeps()
    expect((await call(deps, 'GET', `/admin/sweep/intake/next?runId=${RUN}&limit=${n}`)).status).toBe(200)
    expect(deps.next).toHaveBeenCalledWith(RUN, n)
  })
  it.each(['0', '26', '-1', '2.5', 'x', ''])('400 for a limit of %j', async (n) => {
    const deps = mkDeps()
    expect((await call(deps, 'GET', `/admin/sweep/intake/next?runId=${RUN}&limit=${n}`)).status).toBe(400)
    expect(deps.next).not.toHaveBeenCalled()
  })
  it('400 with no runId or a runId that is not an id', async () => {
    const deps = mkDeps()
    expect((await call(deps, 'GET', '/admin/sweep/intake/next')).status).toBe(400)
    expect((await call(deps, 'GET', '/admin/sweep/intake/next?runId=abc')).status).toBe(400)
    expect(deps.next).not.toHaveBeenCalled()
  })
  it('a failing read is a 500', async () => {
    const deps = mkDeps({ next: vi.fn(async () => { throw new Error('x') }) })
    expect((await call(deps, 'GET', `/admin/sweep/intake/next?runId=${RUN}`)).status).toBe(500)
  })
})

describe('POST /admin/sweep/intake/:id/drop', () => {
  const path = `/admin/sweep/intake/${ROW}/drop`
  it('needs the sweep token', async () => {
    const deps = mkDeps()
    expect((await call(deps, 'POST', path, { runId: RUN, reason: 'unreachable' }, 'wrong')).status).toBe(401)
    expect(deps.drop).not.toHaveBeenCalled()
  })
  it('drops a row this run holds', async () => {
    const deps = mkDeps()
    const res = await call(deps, 'POST', path, { runId: RUN, reason: '  unreachable ' })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ result: 'dropped' })
    expect(deps.drop).toHaveBeenCalledWith(RUN, ROW, 'unreachable')
  })
  it('a row another run holds (the wrong run) is notTaken', async () => {
    const OTHER = '44444444-4444-4444-8444-444444444444'
    const deps = mkDeps({ drop: vi.fn(async (runId: string) => (runId === RUN ? 'dropped' as const : 'notTaken' as const)) })
    const res = await call(deps, 'POST', path, { runId: OTHER, reason: 'unreachable' })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ result: 'notTaken' })
    expect(deps.drop).toHaveBeenCalledWith(OTHER, ROW, 'unreachable')
  })
  it('404 for a row id that is not an id', async () => {
    const deps = mkDeps()
    expect((await call(deps, 'POST', '/admin/sweep/intake/nope/drop', { runId: RUN, reason: 'x' })).status).toBe(404)
    expect(deps.drop).not.toHaveBeenCalled()
  })
  it.each([
    ['no runId', { reason: 'x' }],
    ['a bad runId', { runId: 'x', reason: 'x' }],
    ['no reason', { runId: RUN }],
    ['an empty reason', { runId: RUN, reason: '   ' }],
    ['a reason over 200', { runId: RUN, reason: 'x'.repeat(201) }],
    ['not JSON', 'nope'],
  ])('400 for %s', async (_what, body) => {
    const deps = mkDeps()
    expect((await call(deps, 'POST', path, body)).status).toBe(400)
    expect(deps.drop).not.toHaveBeenCalled()
  })
})

describe('intake SQL and readers', () => {
  it('binds the import as text then jsonb', () => {
    expect(INTAKE_UPSERT_SQL).toContain('bestie.intake_upsert_overture($1::text::jsonb)')
    expect(INTAKE_UPSERT_SQL).not.toMatch(/\$\d+::jsonb/)
  })
  it('takes rows only for a running run', () => {
    expect(INTAKE_NEXT_SQL).toContain('bestie.intake_take(')
    expect(INTAKE_NEXT_SQL).toContain("r.status = 'running'")
  })
  it('drops through intake_drop', () => {
    expect(INTAKE_DROP_SQL).toContain('bestie.intake_drop($1::uuid, $2::uuid, $3)')
  })
  it('reads rows into items, leaving the position out', () => {
    const rows = [{ id: ROW, route: 'ren', name: null, website: 'https://calmyoga.ae', area: null, overture_category: null,
      pillar: 'move', note: 'lovely', lat: 25.1, lng: 55.2, overture_id: 'ov', overture_confidence: 0.9 }]
    expect(intakeItemsFrom(rows)).toEqual([{ intakeId: ROW, route: 'ren', name: null, website: 'https://calmyoga.ae', area: null,
      overtureCategory: null, pillar: 'move', note: 'lovely' }])
    expect(intakeItemsFrom(null)).toEqual([])
  })
})
