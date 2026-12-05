import { describe, expect, it, vi } from 'vitest'
import { Hono } from 'hono'
import { LATEST_RUN_SQL, PLACE_CARD_SQL, REVIEW_SQL, getLatestRun, getPlaceCard, getReview, latestRunFrom, placeCardFrom, reviewFrom, type CatalogueReadDeps } from './catalogueRead'

const ID = '11111111-1111-4111-8111-111111111111'
const empty = { places: [], activities: [], events: [], content: [], runs: [] }

describe('reviewFrom', () => {
  it('totals the four groups and maps content kinds', () => {
    const r = reviewFrom({
      places: [{ id: ID, name: 'A', areaText: 'x', lat: '25.07', lng: '55.145', activities: ['Pottery'], foundAt: 't', runId: null }],
      activities: [{ placeId: ID, itemId: ID, placeName: 'A', title: 'T', priceMinAed: '10.00', priceMaxAed: '20', durationMin: null, foundAt: 't', runId: null }],
      events: [{ id: ID, title: 'E', timeNote: null, endsOn: null, sourceUrl: null, placeId: null, placeName: null, foundAt: 't', runId: null }],
      content: [
        { id: ID, title: 'C', source: 'youtube', url: 'u', heldBecause: null, foundAt: 't' },
        { id: ID, title: 'D', source: 'apple_podcasts', url: 'u', heldBecause: 'r', foundAt: 't' },
        { id: ID, title: 'F', source: 'recipe_api', url: 'u', heldBecause: null, foundAt: 't' },
        { id: ID, title: 'G', source: 'manual', url: 'u', heldBecause: null, foundAt: 't' },
      ],
      runs: [{ id: ID, startedAt: 't' }],
    })
    expect(r.total).toBe(7)
    expect(r.content.map((c) => c.kind)).toEqual(['Video', 'Podcast', 'Recipe', 'Other'])
    expect(r.places[0]).toMatchObject({ short: 'JLT', km: 0 })
    expect(r.activities[0].priceMinAed).toBe(10)
  })
  it('gives a place with no position no distance but keeps its area text', () => {
    const r = reviewFrom({ ...empty, places: [{ id: ID, name: 'A', areaText: 'Somewhere', lat: null, lng: null, activities: [], foundAt: 't', runId: null }] })
    expect(r.places[0]).toMatchObject({ short: null, km: null, areaText: 'Somewhere' })
  })
  it('copes with a missing result', () => {
    expect(reviewFrom(null).total).toBe(0)
  })
})

describe('placeCardFrom', () => {
  it('turns numeric strings into numbers', () => {
    const c = placeCardFrom({
      id: ID, name: 'A', status: 'pending', areaText: null, website: null, listingUrl: null, openingHours: { a: 1 }, lat: '25.07', lng: '55.145',
      activities: [{ itemId: ID, title: 'T', status: 'pending', priceMinAed: '10.50', priceMaxAed: '20', durationMin: '60', priceSource: null }],
      signals: [],
    })!
    expect(c.position).toEqual({ lat: 25.07, lng: 55.145 })
    expect(c.nearest?.short).toBe('JLT')
    expect(c.activities[0]).toMatchObject({ priceMinAed: 10.5, priceMaxAed: 20, durationMin: 60 })
  })
  it('is null for a null result', () => expect(placeCardFrom(null)).toBeNull())
})

describe('latestRunFrom', () => {
  it('passes counts through as they are', () => {
    const counts = { places: 3, odd: 'x' }
    const r = latestRunFrom({ id: ID, status: 'done', startedAt: 's', finishedAt: null, counts, waitingNow: '2', changesNow: 1, undoneAt: null })!
    expect(r.counts).toBe(counts)
    expect(r.waitingNow).toBe(2)
  })
  it('is null for a null result', () => expect(latestRunFrom(null)).toBeNull())
  it('passes sources through as they are', () => {
    const sources = { fresha: 'failed', zomato: 'ok' }
    expect(latestRunFrom({ id: ID, status: 'done', startedAt: 's', finishedAt: null, counts: {}, sources, waitingNow: 0, changesNow: 0, undoneAt: null })!.sources).toBe(sources)
  })
  it('passes stoppedByError through as a boolean, false when it is missing', () => {
    const base = { id: ID, status: 'failed', startedAt: 's', finishedAt: 'f', counts: {}, waitingNow: 0, changesNow: 0, undoneAt: null }
    expect(latestRunFrom({ ...base, stoppedByError: true })!.stoppedByError).toBe(true)
    expect(latestRunFrom({ ...base, stoppedByError: false })!.stoppedByError).toBe(false)
    expect(latestRunFrom(base)!.stoppedByError).toBe(false)
  })
  it('says whether the run recorded an error, never the error text', () => {
    expect(LATEST_RUN_SQL).toContain("'stoppedByError', r.error is not null")
    expect(LATEST_RUN_SQL).not.toContain("'error'")
    expect(LATEST_RUN_SQL).not.toMatch(/\$\d+::jsonb/)
  })
  it('selects the sources column and keeps the Dubai-date filter', () => {
    expect(LATEST_RUN_SQL).toContain("'sources', r.sources")
    expect(LATEST_RUN_SQL).toContain("'Asia/Dubai'")
  })
})

function appWith(deps: CatalogueReadDeps) {
  const app = new Hono()
  app.get('/review', (c) => getReview(c, deps))
  app.get('/places/:placeId', (c) => getPlaceCard(c, deps))
  app.get('/run', (c) => getLatestRun(c, deps))
  return app
}
const deps = (over: Partial<CatalogueReadDeps> = {}): CatalogueReadDeps => ({
  review: vi.fn(async () => empty), placeCard: vi.fn(async () => null), latestRun: vi.fn(async () => null), ...over,
})

describe('handlers', () => {
  it('getPlaceCard: a non-UUID is 404 and nothing is called', async () => {
    const d = deps()
    const res = await appWith(d).request('/places/nope')
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ problem: "That's no longer here." })
    expect(d.placeCard).not.toHaveBeenCalled()
  })
  it('getPlaceCard: reads the placeId param', async () => {
    const d = deps({ placeCard: vi.fn(async () => ({ id: ID, name: 'A', status: 'pending', activities: [], signals: [] })) })
    expect((await appWith(d).request(`/places/${ID}`)).status).toBe(200)
    expect(d.placeCard).toHaveBeenCalledWith(ID)
  })
  it('getPlaceCard: a null result is 404', async () => {
    expect((await appWith(deps()).request(`/places/${ID}`)).status).toBe(404)
  })
  it('getPlaceCard: a thrown dep is 500 with no detail', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await appWith(deps({ placeCard: async () => { throw new Error('secret db detail') } })).request(`/places/${ID}`)
    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ problem: 'Something went wrong. Try again.' })
    spy.mockRestore()
  })
  it('getReview answers { data }', async () => {
    const res = await appWith(deps()).request('/review')
    expect(res.status).toBe(200)
    expect((await res.json()).data.total).toBe(0)
  })
  it('getLatestRun: no run at all is 200 with null data; a run answers { data }', async () => {
    const none = await appWith(deps()).request('/run')
    expect(none.status).toBe(200)
    expect(await none.json()).toEqual({ data: null })
    const d = deps({ latestRun: async () => ({ id: ID, status: 'done', startedAt: 's', finishedAt: null, counts: {}, waitingNow: 0, changesNow: 0, undoneAt: null }) })
    expect((await (await appWith(d).request('/run')).json()).data.id).toBe(ID)
  })
  it('getReview and getLatestRun: a thrown dep is 500', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const boom = async () => { throw new Error('x') }
    expect((await appWith(deps({ review: boom })).request('/review')).status).toBe(500)
    expect((await appWith(deps({ latestRun: boom })).request('/run')).status).toBe(500)
    spy.mockRestore()
  })
})

describe('suggestedByMember and source (Ruling R3)', () => {
  it('review rows carry suggestedByMember, false unless true', () => {
    const base = { id: ID, name: 'A', areaText: null, lat: null, lng: null, activities: [], foundAt: 't', runId: null }
    const r = reviewFrom({ ...empty, places: [{ ...base, suggestedByMember: true }, base] })
    expect(r.places.map((p) => p.suggestedByMember)).toEqual([true, false])
  })
  it('REVIEW_SQL reads it from a member intake row linked by place_id', () => {
    expect(REVIEW_SQL).toContain('bestie.catalogue_intake')
    expect(REVIEW_SQL).toContain("route = 'member'")
    expect(REVIEW_SQL).toContain('.place_id = pl.id')
    expect(REVIEW_SQL).toContain("'suggestedByMember'")
  })
  it('the place card carries source, google when missing', () => {
    expect(PLACE_CARD_SQL).toContain("'source', pl.source")
    const c = { id: ID, name: 'A', status: 'pending', activities: [], signals: [] }
    expect(placeCardFrom({ ...c, source: 'manual' })!.source).toBe('manual')
    expect(placeCardFrom(c)!.source).toBe('google')
  })
})
