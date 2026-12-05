import { describe, expect, it, vi } from 'vitest'
import { createAdminApp, type AdminDeps } from './app'
import { REVIEW_SQL } from './catalogueRead'
import { ADD_EVENT_SQL, ADD_PLACE_SQL, INTAKE_FOR_FIND_SQL, REQUEUE_CAPPED_SQL, PRECHECK_SQL, ENABLED_SOURCE_HOSTS, sourceEnabled, parseEventFind, parsePlaceFind, placeIdFor, precheckFrom, intakeForFindFrom, writeResultFrom, type IntakeForFind, type Precheck, type SweepFindsDeps } from './sweepFinds'

const RUN = '11111111-1111-4111-8111-111111111111'
const NOW = new Date('2026-11-29T10:00:00Z') // Dubai date 2026-11-29

const pre = (over: Partial<Precheck> = {}): Precheck => ({
  open: true,
  stored: 0,
  activities: [{ slug: 'yoga', pillars: ['move'] }, { slug: 'bowl', pillars: ['meal'] }],
  ...over,
})
const INTAKE = '33333333-3333-4333-8333-333333333333'
const intake = (over: Partial<NonNullable<IntakeForFind['intake']>> = {}, trustedSlugs = ['yoga', 'sauna']): IntakeForFind => ({
  intake: { route: 'overture', overtureId: 'ov-1', overtureConfidence: 0.8, host: 'calmyoga.example.test', ...over },
  trustedSlugs,
})
const goodHit = { id: 'g1', displayName: { text: 'Calm Yoga Studio' }, location: { latitude: 25.08, longitude: 55.14 }, googleMapsUri: 'https://maps.google.com/?cid=1' }
const searchResponse = (places: unknown[]) => ({ ok: true, status: 200, json: async () => ({ places }) }) as unknown as Response

function mkDeps(over: Partial<SweepFindsDeps> = {}, hits: unknown[] = [goodHit]) {
  const fetch = vi.fn(async () => searchResponse(hits))
  const reserve = vi.fn(async () => true)
  const deps = {
    precheck: vi.fn(async () => pre()),
    addPlace: vi.fn(async () => 'added' as const),
    intakeForFind: vi.fn(async (): Promise<IntakeForFind> => intake()),
    requeueCapped: vi.fn(async () => {}),
    venues: vi.fn(async () => []),
    addEvent: vi.fn(async () => 'added' as const),
    google: { key: 'KEY', fetch: fetch as unknown as typeof globalThis.fetch, reserve },
    now: () => NOW,
    ...over,
  } as SweepFindsDeps
  return { deps, fetch, reserve }
}

const placeBody = (over: Record<string, unknown> = {}) => ({
  runId: RUN, name: 'Calm Yoga Studio', area: 'Marina', website: 'https://calmyoga.example.test', sourceUrl: 'https://thewellbeingvoice.com/directory/calm',
  activities: [{ slug: 'yoga', priceMinAed: 80, priceMaxAed: 120, durationMin: 60, priceSource: 'https://calmyoga.example.test/prices' }],
  signals: [{ kind: 'ambience', text: 'A calm room', evidenceUrl: 'https://calmyoga.example.test/about' }],
  ...over,
})
const eventBody = (over: Record<string, unknown> = {}) => ({
  runId: RUN, title: 'Sunset market', timeNote: 'Evenings', endsOn: '2026-12-31', sourceUrl: 'https://thewellbeingvoice.com/events/1',
  venueName: 'Calm Yoga Studio', pillars: ['meet_up'], kind: 'event', energyFit: ['low', 'steady'], intensity: 2, durationMin: 90, costAed: 0,
  ...over,
})

const post = (deps: SweepFindsDeps, path: 'places' | 'events', body: unknown, token = 'tok') =>
  createAdminApp({ sweep: { token: 'tok', runs: {}, finds: deps } } as unknown as AdminDeps).request(`/admin/sweep/${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
const result = async (res: Response) => (await res.json() as { result: unknown }).result

describe('POST /admin/sweep/places', () => {
  it('needs the sweep token', async () => {
    const { deps, fetch } = mkDeps()
    expect((await post(deps, 'places', placeBody(), 'wrong')).status).toBe(401)
    expect(deps.precheck).not.toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
  })

  it("adds a good find: matches Google, then writes with the Google id and never Google's position", async () => {
    const { deps, reserve } = mkDeps()
    const res = await post(deps, 'places', placeBody())
    expect(res.status).toBe(200)
    expect(await result(res)).toBe('added')
    expect(reserve).toHaveBeenCalledWith('search', 1, 4000)
    expect(deps.addPlace).toHaveBeenCalledWith(expect.objectContaining({ placeId: 'g1', name: 'Calm Yoga Studio', runId: RUN, trusted: false }))
    const written = (deps.addPlace as ReturnType<typeof vi.fn>).mock.calls[0][0]
    expect(written).not.toHaveProperty('lat')
    expect(written).not.toHaveProperty('lng')
    expect(written).not.toHaveProperty('source')
    expect(written).not.toHaveProperty('intakeId')
    expect(deps.intakeForFind).not.toHaveBeenCalled()
  })

  it('a find without intakeId from a non-listing host is still refused as not enabled', async () => {
    const { deps, fetch } = mkDeps()
    expect(await result(await post(deps, 'places', placeBody({ sourceUrl: 'https://calmyoga.example.test/about' })))).toEqual({ refused: 'invalid', problem: "That source isn't enabled" })
    expect(fetch).not.toHaveBeenCalled()
    expect(deps.addPlace).not.toHaveBeenCalled()
  })

  it("answers known when the write says the place is known", async () => {
    const { deps } = mkDeps({ addPlace: vi.fn(async () => 'known' as const) })
    expect(await result(await post(deps, 'places', placeBody()))).toBe('known')
  })

  it('answers capped, and spends no Google call, when the run already holds 30', async () => {
    const { deps, fetch, reserve } = mkDeps({ precheck: vi.fn(async () => pre({ stored: 30 })) })
    expect(await result(await post(deps, 'places', placeBody()))).toBe('capped')
    expect(reserve).not.toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
    expect(deps.addPlace).not.toHaveBeenCalled()
  })

  it('the 30th is still allowed (29 stored)', async () => {
    const { deps } = mkDeps({ precheck: vi.fn(async () => pre({ stored: 29 })) })
    expect(await result(await post(deps, 'places', placeBody()))).toBe('added')
  })

  it('refuses runNotOpen, and spends no Google call, when the run is not open', async () => {
    const { deps, fetch, reserve } = mkDeps({ precheck: vi.fn(async () => pre({ open: false })) })
    expect(await result(await post(deps, 'places', placeBody()))).toEqual({ refused: 'runNotOpen' })
    expect(reserve).not.toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('refuses an unknown slug before Google', async () => {
    const { deps, fetch } = mkDeps()
    const body = placeBody({ activities: [{ slug: 'nosuch', priceMinAed: 1, priceMaxAed: 2, priceSource: 'https://x.example.test/p' }] })
    expect(await result(await post(deps, 'places', body))).toMatchObject({ refused: 'unknownActivity' })
    expect(fetch).not.toHaveBeenCalled()
  })

  it('refuses walk, a catalogue slug that needs no place, before Google (the pre-check lists only needs_place slugs)', async () => {
    // The pre-check SQL leaves walk out, so it comes back with only yoga.
    const { deps, fetch } = mkDeps({ precheck: vi.fn(async () => pre({ activities: [{ slug: 'yoga', pillars: ['move'] }] })) })
    const body = placeBody({ activities: [
      { slug: 'yoga', priceMinAed: 80, priceMaxAed: 120, priceSource: 'https://calmyoga.example.test/prices' },
      { slug: 'walk', priceMinAed: 0, priceMaxAed: 0, priceSource: 'https://calmyoga.example.test/prices' },
    ] })
    expect(await result(await post(deps, 'places', body))).toEqual({ refused: 'unknownActivity', problem: 'walk is not one of the activities' })
    expect(deps.precheck).toHaveBeenCalledWith(RUN, ['yoga', 'walk'])
    expect(fetch).not.toHaveBeenCalled()
    expect(deps.addPlace).not.toHaveBeenCalled()
  })

  it('refuses an upside-down price range with the live words', async () => {
    const { deps, fetch } = mkDeps()
    const body = placeBody({ activities: [{ slug: 'yoga', priceMinAed: 200, priceMaxAed: 150, priceSource: 'https://x.example.test/p' }] })
    expect(await result(await post(deps, 'places', body))).toEqual({ refused: 'invalid', problem: "Check the prices: the lowest can't be above the highest." })
    expect(deps.precheck).not.toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('a place to eat with a cheapest fit of 320 is mealTooDear, before Google', async () => {
    const { deps, fetch } = mkDeps()
    const body = placeBody({ activities: [{ slug: 'bowl', priceMinAed: 80, priceMaxAed: 120, priceSource: 'https://x.example.test/p' }], mealCheapestFitAed: 320 })
    expect(await result(await post(deps, 'places', body))).toMatchObject({ refused: 'mealTooDear' })
    expect(fetch).not.toHaveBeenCalled()
  })

  it('a place to eat with no cheapest fit given is mealTooDear; 300 passes', async () => {
    const eat = { activities: [{ slug: 'bowl', priceMinAed: 80, priceMaxAed: 120, priceSource: 'https://x.example.test/p' }] }
    expect(await result(await post(mkDeps().deps, 'places', placeBody(eat)))).toMatchObject({ refused: 'mealTooDear' })
    expect(await result(await post(mkDeps().deps, 'places', placeBody({ ...eat, mealCheapestFitAed: 300 })))).toBe('added')
  })

  it('a place that is not to eat ignores mealCheapestFitAed', async () => {
    expect(await result(await post(mkDeps().deps, 'places', placeBody({ mealCheapestFitAed: 900 })))).toBe('added')
  })

  it('a find with one eat activity among others is a place to eat', async () => {
    const body = placeBody({ activities: [
      { slug: 'yoga', priceMinAed: 1, priceMaxAed: 2, priceSource: 'https://x.example.test/p' },
      { slug: 'bowl', priceMinAed: 1, priceMaxAed: 2, priceSource: 'https://x.example.test/p' },
    ] })
    expect(await result(await post(mkDeps().deps, 'places', body))).toMatchObject({ refused: 'mealTooDear' })
  })

  it('no Dubai match on Google is noGoogleMatch and nothing is written', async () => {
    const abuDhabi = { ...goodHit, location: { latitude: 24.45, longitude: 54.38 } }
    const { deps } = mkDeps({}, [abuDhabi])
    expect(await result(await post(deps, 'places', placeBody()))).toMatchObject({ refused: 'noGoogleMatch' })
    expect(deps.addPlace).not.toHaveBeenCalled()
  })

  it('a refused Google reservation is paused, with no fetch and nothing written', async () => {
    const { deps, fetch, reserve } = mkDeps()
    reserve.mockResolvedValue(false)
    expect(await result(await post(deps, 'places', placeBody()))).toMatchObject({ refused: 'paused' })
    expect(fetch).not.toHaveBeenCalled()
    expect(deps.addPlace).not.toHaveBeenCalled()
  })

  it('Google unavailable is a 502, not a find result, and nothing is written', async () => {
    const { deps, fetch } = mkDeps()
    fetch.mockRejectedValue(new Error('network'))
    const res = await post(deps, 'places', placeBody())
    expect(res.status).toBe(502)
    expect(deps.addPlace).not.toHaveBeenCalled()
  })

  it('no Google key is a 502 and spends nothing', async () => {
    const { deps, reserve } = mkDeps()
    deps.google.key = null
    expect((await post(deps, 'places', placeBody())).status).toBe(502)
    expect(reserve).not.toHaveBeenCalled()
  })

  it('a write that finds the run closed or capped under its lock is passed on', async () => {
    expect(await result(await post(mkDeps({ addPlace: vi.fn(async () => 'runNotOpen' as const) }).deps, 'places', placeBody()))).toEqual({ refused: 'runNotOpen' })
    expect(await result(await post(mkDeps({ addPlace: vi.fn(async () => 'capped' as const) }).deps, 'places', placeBody()))).toBe('capped')
  })

  it('a failing store is a 500 with no detail', async () => {
    const { deps } = mkDeps({ addPlace: vi.fn(async () => { throw new Error('boom: secret detail') }) })
    const res = await post(deps, 'places', placeBody())
    expect(res.status).toBe(500)
    expect(JSON.stringify(await res.json())).not.toContain('secret')
  })

  it('a body that is not JSON is invalid', async () => {
    expect(await result(await post(mkDeps().deps, 'places', 'nope'))).toMatchObject({ refused: 'invalid' })
  })
})

describe('POST /admin/sweep/places with an intakeId', () => {
  const own = (over: Record<string, unknown> = {}) => placeBody({
    intakeId: INTAKE, sourceUrl: 'https://calmyoga.example.test/', website: 'https://www.calmyoga.example.test',
    activities: [{ slug: 'yoga', priceMinAed: 80, priceMaxAed: 120, priceSource: 'https://calmyoga.example.test/prices' }],
    ...over,
  })
  const written = (deps: SweepFindsDeps) => (deps.addPlace as ReturnType<typeof vi.fn>).mock.calls[0][0] as Record<string, unknown>

  it("takes the venue's own site as sourceUrl, and reads the intake row and trusted slugs once", async () => {
    const { deps } = mkDeps()
    expect(await result(await post(deps, 'places', own()))).toBe('added')
    expect(deps.intakeForFind).toHaveBeenCalledTimes(1)
    expect(deps.intakeForFind).toHaveBeenCalledWith(INTAKE, RUN)
    expect(written(deps)).toMatchObject({ intakeId: INTAKE, placeId: 'g1' })
  })

  it('a trusted-eligible find sends trusted: true, and the answer trusted is passed on', async () => {
    const { deps } = mkDeps({ addPlace: vi.fn(async () => 'trusted' as const) })
    expect(await result(await post(deps, 'places', own()))).toBe('trusted')
    expect(written(deps).trusted).toBe(true)
  })

  it('an untrusted slug, or a Member row, sends trusted: false', async () => {
    const a = mkDeps({ intakeForFind: vi.fn(async () => intake({}, ['sauna'])) })
    await post(a.deps, 'places', own())
    expect(written(a.deps).trusted).toBe(false)
    const b = mkDeps({ intakeForFind: vi.fn(async () => intake({ route: 'member', overtureId: null, overtureConfidence: null })) })
    await post(b.deps, 'places', own())
    expect(written(b.deps).trusted).toBe(false)
  })

  it('a price read off another host than the website is refused', async () => {
    const { deps, fetch } = mkDeps()
    const body = own({ activities: [{ slug: 'yoga', priceMinAed: 80, priceMaxAed: 120, priceSource: 'https://fresha.com/calm' }] })
    expect(await result(await post(deps, 'places', body))).toMatchObject({ refused: 'invalid' })
    expect(fetch).not.toHaveBeenCalled()
    expect(deps.addPlace).not.toHaveBeenCalled()
  })

  it('a sourceUrl on a host that is neither enabled nor the venue site is refused', async () => {
    const { deps } = mkDeps()
    expect(await result(await post(deps, 'places', own({ sourceUrl: 'https://elsewhere.example.test/x' })))).toEqual({ refused: 'invalid', problem: "That source isn't enabled" })
    expect(deps.addPlace).not.toHaveBeenCalled()
  })

  it('an intakeId find needs a website', async () => {
    const { deps } = mkDeps()
    expect(await result(await post(deps, 'places', own({ website: undefined })))).toMatchObject({ refused: 'invalid' })
    expect(deps.addPlace).not.toHaveBeenCalled()
  })

  it('an intakeId that is not an id is invalid', async () => {
    const { deps } = mkDeps()
    expect(await result(await post(deps, 'places', own({ intakeId: 'nope' })))).toMatchObject({ refused: 'invalid' })
    expect(deps.precheck).not.toHaveBeenCalled()
  })

  it('an intake row this run does not hold is refused, with no Google call', async () => {
    const { deps, fetch } = mkDeps({ intakeForFind: vi.fn(async () => ({ intake: null, trustedSlugs: ['yoga'] })) })
    expect(await result(await post(deps, 'places', own()))).toMatchObject({ refused: 'invalid' })
    expect(fetch).not.toHaveBeenCalled()
    expect(deps.addPlace).not.toHaveBeenCalled()
  })

  it("no Google match on a row with no Overture id: written pending as manual, sourceId the intake row's id (R13), never noGoogleMatch", async () => {
    const { deps } = mkDeps({ intakeForFind: vi.fn(async () => intake({ route: 'ren', overtureId: null, overtureConfidence: null })) }, [])
    expect(await result(await post(deps, 'places', own()))).toBe('added')
    const w = written(deps)
    expect(w).toMatchObject({ source: 'manual', sourceId: INTAKE, intakeId: INTAKE, trusted: false })
    expect(w).not.toHaveProperty('lat')
    expect(w).not.toHaveProperty('lng')
    expect(w.placeId).toBeUndefined()
  })

  it('no Google match on a row with an Overture id: written pending as overture, sourceId the Overture id', async () => {
    const { deps } = mkDeps({}, [])
    expect(await result(await post(deps, 'places', own()))).toBe('added')
    expect(written(deps)).toMatchObject({ source: 'overture', sourceId: 'ov-1', trusted: false })
  })

  it("trusted needs the find's website on the intake row's own host", async () => {
    const { deps } = mkDeps({ intakeForFind: vi.fn(async () => intake({ host: 'othervenue.example.test' })) })
    await post(deps, 'places', own())
    expect(written(deps).trusted).toBe(false)
    const noSite = mkDeps({ intakeForFind: vi.fn(async () => intake({ route: 'ren', overtureId: null, overtureConfidence: null, host: null })) })
    await post(noSite.deps, 'places', own())
    expect(written(noSite.deps).trusted).toBe(true)
  })

  it('an Overture row at good confidence with its website and price on fresha.com is refused, never trusted', async () => {
    const { deps, fetch } = mkDeps({ intakeForFind: vi.fn(async () => intake({ overtureConfidence: 0.9, host: 'fresha.com' })) })
    const body = own({ website: 'https://www.fresha.com/a/calm', sourceUrl: 'https://www.fresha.com/a/calm',
      activities: [{ slug: 'yoga', priceMinAed: 80, priceMaxAed: 120, priceSource: 'https://fresha.com/a/calm/prices' }] })
    expect(await result(await post(deps, 'places', body))).toEqual({ refused: 'invalid', problem: "That's not the venue's own website" })
    expect(fetch).not.toHaveBeenCalled()
    expect(deps.addPlace).not.toHaveBeenCalled()
  })

  it('an intakeId find with an Instagram website is refused as not the venue site', async () => {
    const { deps } = mkDeps()
    const body = own({ website: 'https://instagram.com/calm', sourceUrl: 'https://instagram.com/calm',
      activities: [{ slug: 'yoga', priceMinAed: 80, priceMaxAed: 120, priceSource: 'https://instagram.com/calm' }] })
    expect(await result(await post(deps, 'places', body))).toEqual({ refused: 'invalid', problem: "That's not the venue's own website" })
  })

  it('an intakeId find with a Time Out Dubai website is refused as not the venue site', async () => {
    const { deps, fetch } = mkDeps()
    const body = own({ website: 'https://www.timeoutdubai.com/wellness/calm', sourceUrl: 'https://www.timeoutdubai.com/wellness/calm',
      activities: [{ slug: 'yoga', priceMinAed: 80, priceMaxAed: 120, priceSource: 'https://www.timeoutdubai.com/wellness/calm' }] })
    expect(await result(await post(deps, 'places', body))).toEqual({ refused: 'invalid', problem: "That's not the venue's own website" })
    expect(fetch).not.toHaveBeenCalled()
    expect(deps.addPlace).not.toHaveBeenCalled()
  })

  it('a find the door caps puts its intake row back in the queue (R10)', async () => {
    const { deps, fetch } = mkDeps({ precheck: vi.fn(async () => pre({ stored: 30 })) })
    expect(await result(await post(deps, 'places', own()))).toBe('capped')
    expect(deps.requeueCapped).toHaveBeenCalledWith(INTAKE, RUN)
    expect(fetch).not.toHaveBeenCalled()
    expect(deps.addPlace).not.toHaveBeenCalled()
  })

  it('a capped find without an intakeId requeues nothing', async () => {
    const { deps } = mkDeps({ precheck: vi.fn(async () => pre({ stored: 30 })) })
    expect(await result(await post(deps, 'places', placeBody()))).toBe('capped')
    expect(deps.requeueCapped).not.toHaveBeenCalled()
  })

  it('a Google search that is paused is still paused with an intakeId', async () => {
    const { deps, reserve } = mkDeps()
    reserve.mockResolvedValue(false)
    expect(await result(await post(deps, 'places', own()))).toMatchObject({ refused: 'paused' })
    expect(deps.addPlace).not.toHaveBeenCalled()
  })
})

describe('INTAKE_FOR_FIND_SQL', () => {
  it('reads the row this run holds and the trusted slugs that are on', () => {
    expect(INTAKE_FOR_FIND_SQL).toContain('from bestie.trusted_slugs t where t."on"')
    expect(INTAKE_FOR_FIND_SQL).toContain("q.state = 'taken' and q.taken_by_run = $2::uuid")
    expect(INTAKE_FOR_FIND_SQL).toContain("'host', bestie.host_of(q.website)")
  })
  it('the requeue puts back only a row this run holds', () => {
    expect(REQUEUE_CAPPED_SQL).toContain("set state = 'queued', taken_by_run = null, outcome = 'capped', updated_at = now()")
    expect(REQUEUE_CAPPED_SQL).toContain("where id = $1::uuid and state = 'taken' and taken_by_run = $2::uuid")
  })
  it('reads the row', () => {
    expect(intakeForFindFrom({ intake: { route: 'ren', overtureId: null, overtureConfidence: null, host: 'calm.ae' }, trustedSlugs: ['yoga'] }))
      .toEqual({ intake: { route: 'ren', overtureId: null, overtureConfidence: null, host: 'calm.ae' }, trustedSlugs: ['yoga'] })
    expect(intakeForFindFrom({ intake: { route: 'ren', overtureId: null, overtureConfidence: null, host: null }, trustedSlugs: [] }).intake?.host).toBeNull()
    expect(intakeForFindFrom({ intake: { route: 'overture', overtureId: 'ov', overtureConfidence: '0.750' }, trustedSlugs: [] }).intake?.overtureConfidence).toBe(0.75)
    expect(intakeForFindFrom(null)).toEqual({ intake: null, trustedSlugs: [] })
  })
})

describe('parsePlaceFind', () => {
  const bad = (over: Record<string, unknown>) => parsePlaceFind(placeBody(over))
  it('accepts a good find', () => expect(typeof parsePlaceFind(placeBody())).toBe('object'))
  it('refuses http links, a bad run id, long text, empty activities, a duplicated slug', () => {
    expect(bad({ sourceUrl: 'http://listing.example.test/x' })).toMatch(/https/)
    expect(bad({ website: 'http://calm.example.test' })).toMatch(/https/)
    expect(bad({ runId: 'abc' })).toMatch(/runId/)
    expect(bad({ name: 'x'.repeat(201) })).toMatch(/200/)
    expect(bad({ activities: [] })).toMatch(/activities/)
    const a = { slug: 'yoga', priceMinAed: 1, priceMaxAed: 2, priceSource: 'https://x.example.test/p' }
    expect(bad({ activities: [a, a] })).toMatch(/twice/)
  })
  it('checks prices, minutes, signals and hours', () => {
    const act = (o: object) => [{ slug: 'yoga', priceMinAed: 1, priceMaxAed: 2, priceSource: 'https://x.example.test/p', ...o }]
    expect(bad({ activities: act({ priceMaxAed: 5001 }) })).toMatch(/0 to 5000/)
    expect(bad({ activities: act({ priceMinAed: -1 }) })).toMatch(/0 to 5000/)
    expect(bad({ activities: act({ priceMinAed: '1' }) })).toMatch(/0 to 5000/)
    expect(bad({ activities: act({ durationMin: 0 }) })).toMatch(/minutes/)
    expect(bad({ activities: act({ priceSource: 'http://x.example.test' }) })).toMatch(/https/)
    expect(bad({ signals: [{ kind: 'nope', text: 'x', evidenceUrl: 'https://x.example.test' }] })).toMatch(/signal kind/)
    expect(bad({ signals: [{ kind: 'ambience', text: 'x'.repeat(141), evidenceUrl: 'https://x.example.test' }] })).toMatch(/140/)
    expect(bad({ signals: [{ kind: 'ambience', text: 'ok', evidenceUrl: 'http://x.example.test' }] })).toMatch(/https/)
  })

  it('keeps opening hours only as { weekdayDescriptions } of 1 to 7 lines of 1 to 80 characters; any other shape is dropped and the find is accepted', () => {
    const week = ['Monday: 7 AM - 9 PM', 'Tuesday: 7 AM - 9 PM']
    const hours = (h: unknown) => (parsePlaceFind(placeBody({ openingHours: h })) as { openingHours?: unknown })
    expect(hours({ weekdayDescriptions: week }).openingHours).toEqual({ weekdayDescriptions: week })
    expect(hours({ weekdayDescriptions: week, periods: [{}], openNow: true }).openingHours).toEqual({ weekdayDescriptions: week })
    for (const other of [{ mon: '07-21' }, 'Mon 7-9', ['Mon'], { weekdayDescriptions: [] }, { weekdayDescriptions: Array(8).fill('x') },
      { weekdayDescriptions: ['x'.repeat(81)] }, { weekdayDescriptions: [''] }, { weekdayDescriptions: [1] }, { x: 'y'.repeat(5000) }, null]) {
      const f = hours(other)
      expect(typeof f).toBe('object')
      expect(f.openingHours).toBeUndefined()
    }
  })

  it('a find with a stray hours shape is still added, with no hours stored', async () => {
    const { deps } = mkDeps()
    expect(await result(await post(deps, 'places', placeBody({ openingHours: { mon: '07-21' } })))).toBe('added')
    expect((deps.addPlace as ReturnType<typeof vi.fn>).mock.calls[0][0].openingHours).toBeUndefined()
  })
})

describe('POST /admin/sweep/events', () => {
  it('adds a good event, passing every engine field', async () => {
    const { deps, fetch } = mkDeps()
    expect(await result(await post(deps, 'events', eventBody()))).toBe('added')
    expect(deps.addEvent).toHaveBeenCalledWith({
      runId: RUN, title: 'Sunset market', timeNote: 'Evenings', endsOn: '2026-12-31', sourceUrl: 'https://thewellbeingvoice.com/events/1',
      venueName: 'Calm Yoga Studio', pillars: ['meet_up'], kind: 'event', energyFit: ['low', 'steady'], intensity: 2, durationMin: 90, costAed: 0, placeId: null,
    })
    expect(fetch).not.toHaveBeenCalled() // events never touch Google
  })

  it('a free event (costAed 0) is valid; a missing costAed is noPrice', async () => {
    expect(await result(await post(mkDeps().deps, 'events', eventBody({ costAed: 0 })))).toBe('added')
    const { costAed: _c, ...noCost } = eventBody()
    const { deps } = mkDeps()
    expect(await result(await post(deps, 'events', noCost))).toMatchObject({ refused: 'noPrice' })
    expect(deps.addEvent).not.toHaveBeenCalled()
  })

  it('links the venue when its normalised name matches one known place', async () => {
    const { deps } = mkDeps({ venues: vi.fn(async () => [{ id: 'p1', name: "CALM yoga studio, Dubai!" }, { id: 'p2', name: 'Other' }]) })
    await post(deps, 'events', eventBody())
    expect(deps.addEvent).toHaveBeenCalledWith(expect.objectContaining({ placeId: 'p1' }))
  })

  it('does not link an ambiguous venue, and does not look places up without a venue name', async () => {
    const two = mkDeps({ venues: vi.fn(async () => [{ id: 'p1', name: 'Calm Yoga Studio' }, { id: 'p2', name: 'calm yoga studio' }]) })
    await post(two.deps, 'events', eventBody())
    expect(two.deps.addEvent).toHaveBeenCalledWith(expect.objectContaining({ placeId: null }))
    const { venueName: _v, ...noVenue } = eventBody()
    const none = mkDeps()
    await post(none.deps, 'events', noVenue)
    expect(none.deps.venues).not.toHaveBeenCalled()
  })

  it('posted twice: the second answer is known', async () => {
    const writes = vi.fn().mockResolvedValueOnce('added').mockResolvedValueOnce('known')
    const { deps } = mkDeps({ addEvent: writes })
    expect(await result(await post(deps, 'events', eventBody()))).toBe('added')
    expect(await result(await post(deps, 'events', eventBody()))).toBe('known')
  })

  it('answers capped and runNotOpen from the pre-check without writing', async () => {
    const capped = mkDeps({ precheck: vi.fn(async () => pre({ stored: 30 })) })
    expect(await result(await post(capped.deps, 'events', eventBody()))).toBe('capped')
    expect(capped.deps.addEvent).not.toHaveBeenCalled()
    const closed = mkDeps({ precheck: vi.fn(async () => pre({ open: false })) })
    expect(await result(await post(closed.deps, 'events', eventBody()))).toEqual({ refused: 'runNotOpen' })
  })

  it('an event that ended before the Dubai date is invalid; one ending today is fine', async () => {
    // 2026-11-29T21:00Z is already 2026-11-30 in Dubai
    const late = mkDeps({ now: () => new Date('2026-11-29T21:00:00Z') })
    expect(await result(await post(late.deps, 'events', eventBody({ endsOn: '2026-11-29' })))).toMatchObject({ refused: 'invalid' })
    expect(await result(await post(mkDeps().deps, 'events', eventBody({ endsOn: '2026-11-28' })))).toMatchObject({ refused: 'invalid' })
    expect(await result(await post(mkDeps().deps, 'events', eventBody({ endsOn: '2026-11-29' })))).toBe('added')
  })

  it('refuses a bad date, https-less link, long fields, bad pillars, energy, intensity, duration', () => {
    const p = (o: Record<string, unknown>) => parseEventFind(eventBody(o), '2026-11-29')
    expect(p({ endsOn: '2026-02-30' })).toMatch(/real date/)
    expect(p({ endsOn: 'soon' })).toMatch(/date/)
    expect(p({ sourceUrl: 'http://e.example.test' })).toMatch(/https/)
    expect(p({ title: 'x'.repeat(201) })).toMatch(/200/)
    expect(p({ timeNote: 'x'.repeat(61) })).toMatch(/60/)
    expect(p({ pillars: [] })).toMatch(/pillars/)
    expect(p({ pillars: ['move', 'meal', 'mindset'] })).toMatch(/pillars/)
    expect(p({ pillars: ['dancing'] })).toMatch(/pillars/)
    expect(p({ energyFit: ['wild'] })).toMatch(/energyFit/)
    expect(p({ intensity: 4 })).toMatch(/intensity/)
    expect(p({ durationMin: 0 })).toMatch(/minutes/)
    expect(p({ costAed: -5 })).toMatch(/0 to 5000/)
    expect(p({ costAed: '10' })).toMatch(/0 to 5000/)
  })
})

describe('the write statements', () => {
  it('take the find as JSON text through ::text::jsonb (postgres.js would double-encode a string typed jsonb)', () => {
    expect(ADD_PLACE_SQL).toContain('($1::text::jsonb)')
    expect(ADD_EVENT_SQL).toContain('($1::text::jsonb)')
  })
  it('the pre-check lists only activities that need a place', () => {
    expect(PRECHECK_SQL).toMatch(/where ci\.slug = any\(\$2::text\[\]\) and ci\.needs_place\)/)
    expect(PRECHECK_SQL).not.toMatch(/\$\d+::jsonb/)
  })
})

describe('helpers', () => {
  it('placeIdFor never matches an empty normalised name', () => {
    expect(placeIdFor('Dubai', [{ id: 'p', name: 'Dubai' }])).toBeNull()
    expect(placeIdFor(undefined, [{ id: 'p', name: 'x' }])).toBeNull()
  })
  it('precheckFrom and writeResultFrom read what SQL gives', () => {
    expect(precheckFrom({ open: true, stored: '3', activities: [{ slug: 'yoga', pillars: ['move'] }] })).toEqual({ open: true, stored: 3, activities: [{ slug: 'yoga', pillars: ['move'] }] })
    expect(precheckFrom(null)).toEqual({ open: false, stored: 0, activities: [] })
    expect(writeResultFrom('known')).toBe('known')
    expect(writeResultFrom('trusted')).toBe('trusted')
    expect(() => writeResultFrom('weird')).toThrow()
  })
})

describe('REVIEW_SQL', () => {
  it('hides pending events that ended before the Dubai date', () => {
    const events = /e as \(([\s\S]*?)\n\), c as/.exec(REVIEW_SQL)?.[1] ?? ''
    expect(events).toContain("ci.ends_on is null or ci.ends_on >= (now() at time zone 'Asia/Dubai')::date")
  })
})

describe('the enabled-source list', () => {
  const refusedAs = async (res: Response) => (await res.json() as { result: unknown }).result

  it('accepts an enabled host, with or without www, and a subdomain of it', async () => {
    for (const u of ['https://thewellbeingvoice.com/x', 'https://www.thewellbeingvoice.com/x', 'https://app.thewellbeingvoice.com/x', 'https://thewellbeingvoice.com/directory/1']) {
      expect(sourceEnabled(u), u).toBe(true)
    }
    const { deps } = mkDeps()
    expect(await refusedAs(await post(deps, 'places', placeBody({ sourceUrl: 'https://thewellbeingvoice.com/directory/calm' })))).toBe('added')
  })

  it('refuses a lookalike host before any Google call or write', async () => {
    for (const u of ['https://thewellbeingvoice.com.evil.io/x', 'https://notthewellbeingvoice.com/x', 'https://evil.io/thewellbeingvoice.com', 'https://thewellbeingvoice.com@evil.io/x']) {
      expect(sourceEnabled(u), u).toBe(false)
    }
    const { deps, fetch, reserve } = mkDeps()
    const out = { refused: 'invalid', problem: "That source isn't enabled" }
    expect(await refusedAs(await post(deps, 'places', placeBody({ sourceUrl: 'https://thewellbeingvoice.com.evil.io/x' })))).toEqual(out)
    expect(await refusedAs(await post(deps, 'events', eventBody({ sourceUrl: 'https://thewellbeingvoice.com.evil.io/e' })))).toEqual(out)
    expect(fetch).not.toHaveBeenCalled()
    expect(reserve).not.toHaveBeenCalled()
    expect(deps.addPlace).not.toHaveBeenCalled()
    expect(deps.addEvent).not.toHaveBeenCalled()
  })

  it('accepts the events sources enabled on 2026-11-30: Platinumlist and Happening.ae', async () => {
    expect(ENABLED_SOURCE_HOSTS.platinumlist).toEqual(['platinumlist.net'])
    expect(ENABLED_SOURCE_HOSTS.happening).toEqual(['happening.ae'])
    for (const u of ['https://dubai.platinumlist.net/event-tickets/123/x', 'https://platinumlist.net/event-tickets/1', 'https://www.happening.ae/events/x', 'https://happening.ae/x']) {
      expect(sourceEnabled(u), u).toBe(true)
    }
    for (const u of ['https://platinumlist.net.evil.io/x', 'https://notplatinumlist.net/x', 'https://happening.ae.evil.io/x', 'https://unhappening.ae/x']) {
      expect(sourceEnabled(u), u).toBe(false)
    }
    const { deps } = mkDeps()
    expect(await refusedAs(await post(deps, 'events', eventBody({ sourceUrl: 'https://dubai.platinumlist.net/event-tickets/1/x' })))).not.toEqual({ refused: 'invalid', problem: "That source isn't enabled" })
  })

  it('refuses a dropped or unverified host, and keeps them off the list', async () => {
    for (const u of ['https://privilee.ae/x', 'https://www.privilee.ae/x', 'https://www.zomato.com/dubai', 'https://guide.michelin.com/ae/en/dubai', 'https://www.mindbodyonline.com/explore', 'https://www.fresha.com/a/x',
      'https://www.timeoutdubai.com/x', 'https://www.squaremeal.ae/x', 'https://www.beutics.com/x', 'https://www.visitdubai.com/en/x', 'https://dubainight.com/x', 'https://bodify.ae/x']) {
      expect(sourceEnabled(u), u).toBe(false)
    }
    for (const k of ['privilee', 'zomato', 'michelin', 'mindbody', 'bookretreats', 'getfit', 'timeout', 'squaremeal', 'fresha', 'beutics', 'visitdubai', 'dubainight', 'bodify', 'bookbeauty', 'reshape']) expect(ENABLED_SOURCE_HOSTS[k], k).toBeUndefined()
    const { deps } = mkDeps()
    expect(await refusedAs(await post(deps, 'places', placeBody({ sourceUrl: 'https://www.zomato.com/dubai/x' })))).toEqual({ refused: 'invalid', problem: "That source isn't enabled" })
  })
})
