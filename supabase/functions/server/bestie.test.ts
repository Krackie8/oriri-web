import { describe, expect, it } from 'vitest'
import { checkIn, todayPlan, swapOptions, swapSuggestion, complete, tapPlace, wentTo, undoCompletion, createMemoryPhotoStore, createMemoryBestieStore, EARNS_NOTHING, LEGACY_ENGINE_VERSION, why, type DayPlan, type PlaceCard } from './bestie'
import { mapsUrl, type PlaceOffer } from './placesNearby'
import { travelMin } from './areas'
import { smallCatalogue } from './testCatalogue'
import { sunsetAt } from './morning'
import { dubaiDayBounds } from './proof'
import { FIRST_SEED, QUICK_SEED } from './catalogueSeed'

const MEMBER = { id: 'm1' }
const NOV = new Date('2026-11-16T05:00:00Z') // 09:00 in Dubai, cool season
const JULY = new Date('2026-07-10T05:00:00Z') // hot season

function setup() {
  const store = createMemoryBestieStore({ catalogue: smallCatalogue(), members: [{ id: 'm1', home_area: 'Dubai Marina' }] })
  return store
}

async function plan(store: ReturnType<typeof setup>, input: unknown, now = NOV): Promise<DayPlan> {
  const r = await checkIn(store, MEMBER, input, now)
  if (r.outcome !== 'planned') throw new Error(`expected a plan, got ${JSON.stringify(r)}`)
  return r.plan
}

const pillarsOf = (p: DayPlan) => p.suggestions.flatMap((s) => s.pillars).sort()
// Light versions count too: the whole plan fits her time.
const fullMinutes = (p: DayPlan) => p.suggestions.reduce((t, s) => t + s.minutes, 0)
const totalCost = (p: DayPlan) => p.suggestions.reduce((t, s) => t + s.costAed, 0)

describe('A good day (Steady, 2 hours, AED 250)', () => {
  it('covers each Pillar at most once, fitting her time and budget together', async () => {
    const p = await plan(setup(), { energy: 'steady', minutes: 120, budgetAed: 250 })
    expect(new Set(pillarsOf(p)).size).toBe(pillarsOf(p).length)
    expect(fullMinutes(p)).toBeLessThanOrEqual(120)
    expect(totalCost(p)).toBeLessThanOrEqual(250)
    expect(p.suggestions.some((s) => !s.light && s.costAed > 0)).toBe(true) // her budget gets used
    for (const s of p.suggestions) expect(s.why.length).toBeGreaterThan(10)
  })

  it('records the Check-in and every Suggestion as shown, with the engine version, before she sees it', async () => {
    const store = setup()
    const p = await plan(store, { energy: 'steady', minutes: 120, budgetAed: 250 })
    expect(store.checkIns).toHaveLength(1)
    expect(store.checkIns[0]).toMatchObject({ member_id: 'm1', energy: 'steady', time_min: 120, budget_aed: 250, area: 'Dubai Marina', city: 'dubai' })
    expect(store.suggestions.map((s) => s.id).sort()).toEqual(p.suggestions.map((s) => s.id).sort())
    for (const s of store.suggestions) {
      expect(s.outcome).toBe('shown')
      expect(s.engine_version).toBe(LEGACY_ENGINE_VERSION)
      expect(s.reason).toBeTruthy()
    }
    expect(LEGACY_ENGINE_VERSION).toBe('bestie-10')
  })
})

describe('Only 30 minutes (Low, 30 min, free)', () => {
  it('fills what fits rather than forcing a light version into every Pillar', async () => {
    const p = await plan(setup(), { energy: 'low', minutes: 30, budgetAed: 0, goal: 'unwind' })
    expect(fullMinutes(p)).toBeLessThanOrEqual(30)
    expect(totalCost(p)).toBe(0)
    expect(p.suggestions.length).toBeLessThan(4)
    expect(p.suggestions.map((s) => s.slug)).not.toContain('reachout')
  })

  it('says why a Suggestion is gentle when she is low on energy', async () => {
    const p = await plan(setup(), { energy: 'low', minutes: 60, budgetAed: 0, goal: 'unwind' })
    expect(p.suggestions.filter((s) => !s.light).some((s) => /low energy/i.test(s.why))).toBe(true)
  })
})

describe('A quick pick-me-up (under 30 minutes)', () => {
  it('plans what fits her time instead of refusing her', async () => {
    for (const energy of ['low', 'steady', 'high'])
      for (const minutes of [5, 10, 15, 20, 25, 29])
        for (const budgetAed of [0, 100]) {
          const p = await plan(setup(), { energy, minutes, budgetAed })
          const label = `${energy}/${minutes}/${budgetAed}`
          expect(p.suggestions.length, label).toBeGreaterThan(0)
          expect(fullMinutes(p), label).toBeLessThanOrEqual(minutes)
          expect(totalCost(p), label).toBeLessThanOrEqual(budgetAed)
          expect(new Set(pillarsOf(p)).size, label).toBe(pillarsOf(p).length) // one pick a Pillar at most
          for (const s of p.suggestions) expect(s.why.length, label).toBeGreaterThan(10)
        }
  })

  it('gives five minutes one quick thing', async () => {
    const p = await plan(setup(), { energy: 'low', minutes: 5, budgetAed: 0 })
    expect(p.suggestions).toHaveLength(1)
    expect(p.suggestions[0].minutes).toBe(5)
    expect(p.checkIn.minutes).toBe(5)
  })

  it('fits a couple of quick things into 20 minutes, rather than one long one', async () => {
    const p = await plan(setup(), { energy: 'steady', minutes: 20, budgetAed: 0 })
    expect(p.suggestions.length).toBeGreaterThanOrEqual(2)
  })

  it('reaches for the quick items: a short walk, a coffee, a call', async () => {
    const quick = new Set(QUICK_SEED.map((i) => i.slug))
    const p = await plan(setup(), { energy: 'low', minutes: 20, budgetAed: 0 })
    expect(p.suggestions.some((s) => quick.has(s.slug))).toBe(true)
    const connect = await plan(setup(), { energy: 'low', minutes: 10, budgetAed: 0, goal: 'connect' })
    expect(connect.suggestions.map((s) => s.slug)).toContain('callfriend')
  })

  it('keeps the quick items out of plans of 30 minutes or more', async () => {
    const quick = new Set(QUICK_SEED.map((i) => i.slug))
    for (const energy of ['low', 'steady', 'high'])
      for (const minutes of [30, 60, 120, 240])
        for (const goal of [null, 'connect', 'unwind']) {
          const p = await plan(setup(), { energy, minutes, budgetAed: 100, goal })
          expect(p.suggestions.filter((s) => quick.has(s.slug)), `${energy}/${minutes}/${goal}`).toEqual([])
        }
  })

  it('says it is a quick pick-me-up, not that she is short on time', async () => {
    const p = await plan(setup(), { energy: 'low', minutes: 15, budgetAed: 0 })
    for (const s of p.suggestions) expect(s.why).not.toMatch(/short on time|still counts/i)
    expect(p.suggestions.some((s) => /pick-me-up/i.test(s.why))).toBe(true)
  })
})

describe('fitting across energy x time x budget x goal', () => {
  const energies = ['low', 'steady', 'high']
  const times = [30, 60, 120, 240]
  const budgets = [0, 100, 250, 500]
  const goals = [null, 'recharge', 'focus', 'glow', 'connect', 'unwind']
  it('is never empty, one pick a Pillar at most, and never runs over her time or budget', async () => {
    for (const energy of energies)
      for (const minutes of times)
        for (const budgetAed of budgets)
          for (const goal of goals) {
            const p = await plan(setup(), { energy, minutes, budgetAed, goal })
            const label = `${energy}/${minutes}/${budgetAed}/${goal}`
            expect(p.suggestions.length, label).toBeGreaterThan(0)
            expect(new Set(pillarsOf(p)).size, label).toBe(pillarsOf(p).length)
            expect(fullMinutes(p), label).toBeLessThanOrEqual(minutes)
            expect(totalCost(p), label).toBeLessThanOrEqual(budgetAed)
            expect(p.suggestions.every((s) => s.energyFit.includes(energy as never)), label).toBe(true)
          }
  })
})

describe('a Pillar only when something fits her (Ren, 12-07)', () => {
  const goalsOf = new Map(FIRST_SEED.map((i) => [i.slug, i.goals as string[]]))

  it('leaves out Meet up when nothing for Meet up fits her', async () => {
    const p = await plan(setup(), { energy: 'low', minutes: 30, budgetAed: 0, goal: 'unwind' })
    expect(pillarsOf(p)).not.toContain('meet_up')
    expect(p.suggestions.map((s) => s.slug)).not.toContain('reachout')
  })

  it('offers a real Meet up, such as a friend walk, and never the Stepsisters meetup (DEC-052)', async () => {
    // Low energy rules out the run club, so the friend walk fills Meet up.
    const p = await plan(setup(), { energy: 'low', minutes: 120, budgetAed: 0, goal: 'connect' })
    expect(pillarsOf(p)).toContain('meet_up')
    expect(p.suggestions.find((s) => s.pillars.includes('meet_up'))!.light).toBe(false)
    for (const energy of ['low', 'steady', 'high'])
      for (const goal of ['recharge', 'focus', 'glow', 'connect', 'unwind'])
        for (const minutes of [30, 60, 120, 240]) {
          const q = await plan(setup(), { energy, minutes, budgetAed: 500, goal })
          expect(q.suggestions.map((x) => x.slug)).not.toContain('stepsisters')
          expect(q.suggestions.map((x) => x.title).join(' ')).not.toMatch(/stepsister/i)
        }
  })

  it('a light version gets in only when it suits her goal', async () => {
    for (const goal of ['recharge', 'focus', 'glow', 'connect', 'unwind'])
      for (const minutes of [30, 60, 120]) {
        const p = await plan(setup(), { energy: 'low', minutes, budgetAed: 0, goal })
        for (const s of p.suggestions.filter((x) => x.light)) expect(goalsOf.get(s.slug), `${goal}/${minutes}/${s.slug}`).toContain(goal)
      }
  })
})

describe('two-Pillar items', () => {
  it('a run club fills Move and Meet up as one Suggestion, and says so', async () => {
    const p = await plan(setup(), { energy: 'high', minutes: 120, budgetAed: 0, goal: 'connect' })
    const run = p.suggestions.find((s) => s.slug === 'runclub')
    expect(run?.pillars.sort()).toEqual(['meet_up', 'move'])
    expect(run?.why).toMatch(/Move \+ Meet up/)
    expect(p.suggestions).toHaveLength(3)
    expect(pillarsOf(p)).toEqual(['meal', 'meet_up', 'mindset', 'move'])
  })
})

describe('Dubai heat and sunset', () => {
  it('in the cool months an outdoor Suggestion names the sunset time', async () => {
    const p = await plan(setup(), { energy: 'low', minutes: 60, budgetAed: 0 })
    const outdoor = p.suggestions.find((s) => s.outdoor)!
    expect(outdoor).toBeTruthy()
    expect(outdoor.why).toContain(`Sunset is around ${sunsetAt('2026-11-16')}.`) // the NOAA time (DEC-013)
  })

  it('in the hot months outdoor is still allowed when nothing indoor fits, timed after sunset', async () => {
    const p = await plan(setup(), { energy: 'low', minutes: 60, budgetAed: 0 }, JULY)
    const outdoor = p.suggestions.find((s) => s.outdoor)!
    expect(outdoor.why).toContain(`Go after the ${sunsetAt('2026-07-10')} sunset`)
  })

  it('in the hot months an indoor Move beats an outdoor one that fits as well', async () => {
    const cool = await plan(setup(), { energy: 'high', minutes: 120, budgetAed: 0, goal: 'connect' })
    expect(cool.suggestions.find((s) => s.pillars.includes('move'))?.outdoor).toBe(true)
    const hot = await plan(setup(), { energy: 'high', minutes: 120, budgetAed: 0, goal: 'connect' }, JULY)
    expect(hot.suggestions.find((s) => s.pillars.includes('move'))?.outdoor).toBe(false)
  })
})

describe('the plan day and checking in again', () => {
  it('uses the Dubai date: 01:30 in Dubai is the new day', async () => {
    const p = await plan(setup(), { energy: 'steady', minutes: 60, budgetAed: 0 }, new Date('2026-11-16T21:30:00Z'))
    expect(p.date).toBe('2026-11-17')
  })

  it('checking in again replaces today\'s plan and marks its Suggestions replaced', async () => {
    const store = setup()
    const first = await plan(store, { energy: 'steady', minutes: 120, budgetAed: 250 })
    const second = await plan(store, { energy: 'low', minutes: 30, budgetAed: 0 }, new Date(NOV.getTime() + 3600_000))
    for (const s of store.suggestions.filter((x) => first.suggestions.some((f) => f.id === x.id))) expect(s.outcome).toBe('replaced')
    for (const s of store.suggestions.filter((x) => second.suggestions.some((f) => f.id === x.id))) expect(s.outcome).toBe('shown')
    const today = await todayPlan(store, MEMBER, new Date(NOV.getTime() + 7200_000))
    expect(today?.id).toBe(second.id)
  })

  it('has no plan for a day she has not checked in', async () => {
    const store = setup()
    await plan(store, { energy: 'steady', minutes: 60, budgetAed: 0 })
    expect(await todayPlan(store, MEMBER, new Date('2026-11-17T05:00:00Z'))).toBeNull()
  })
})

describe('the Check-in itself', () => {
  it('uses her Home area unless she picks another from the list', async () => {
    const store = setup()
    expect((await plan(store, { energy: 'low', minutes: 30, budgetAed: 0 })).checkIn.area).toBe('Dubai Marina')
    expect((await plan(store, { energy: 'low', minutes: 30, budgetAed: 0, area: 'Deira' })).checkIn.area).toBe('Deira')
  })

  it('refuses what it cannot plan from, and records nothing', async () => {
    const store = setup()
    const bad = [
      {},
      { energy: 'tired', minutes: 30, budgetAed: 0 },
      { energy: 'low', minutes: 0, budgetAed: 0 },
      { energy: 'low', minutes: 4, budgetAed: 0 }, // under 5 minutes, nothing in the Catalogue fits
      { energy: 'low', minutes: 30.5, budgetAed: 0 },
      { energy: 'low', minutes: 30, budgetAed: -1 },
      { energy: 'low', minutes: 30, budgetAed: 0, goal: 'win' },
      { energy: 'low', minutes: 30, budgetAed: 0, area: 'Mars' },
    ]
    for (const input of bad) expect((await checkIn(store, MEMBER, input, NOV)).outcome, JSON.stringify(input)).toBe('invalid')
    expect(store.checkIns).toHaveLength(0)
  })

  it('a signed-in woman who has not joined gets no plan', async () => {
    const r = await checkIn(setup(), { id: 'stranger' }, { energy: 'low', minutes: 30, budgetAed: 0 }, NOV)
    expect(r.outcome).toBe('notJoined')
  })
})

describe('the why line of a light version', () => {
  it('does not blame her time when she has plenty of it', async () => {
    // Low energy rules out the book, so the journal (light, and it suits Glow) wins Mindset on her goal.
    const p = await plan(setup(), { energy: 'low', minutes: 240, budgetAed: 0, goal: 'glow' })
    const light = p.suggestions.find((s) => s.light)!
    expect(light).toBeTruthy()
    expect(light.why).not.toMatch(/short on time/i)
    expect(light.why).toMatch(/It still counts/)
  })

  it('names her time when time is what ran out', async () => {
    // Reformer takes 50 of her 60 minutes; the glow bowl would have suited her but needs 15.
    const p = await plan(setup(), { energy: 'steady', minutes: 60, budgetAed: 250, goal: 'glow' })
    expect(p.suggestions.filter((s) => s.light).some((s) => /short on time/i.test(s.why))).toBe(true)
  })
})

describe('the why line and prices (DEC-026)', () => {
  it('why line names her budget, not a price', () => {
    const item = (costAed: number) => ({ id: 'x', light: false, pillars: ['move'], goals: [], outdoor: false, kind: 'workout', costAed }) as never
    const input = { energy: 'steady', minutes: 60, budgetAed: 250, goal: null, area: 'Deira' } as never
    for (const cost of [0, 120]) expect(why(item(cost), input, '2026-11-16', false)).toBe('Fits your 60 minutes and your budget.')
  })
})

describe('the store keeps venues and the Suggestion snapshot', () => {
  const offer = {
    placeId: 'p1', catalogueItemId: 'cat-reformer', name: 'Studio One', area: 'Dubai Marina', lat: 25.08, lng: 55.14,
    googlePlaceId: 'g1', priceMaxAed: 140, durationMin: 50, priceCheckedAt: '2026-12-01T00:00:00.000Z',
  }
  const card = { name: 'Studio One', area: 'Dubai Marina', lat: 25.08, lng: 55.14, googlePlaceId: 'g1' }

  it('memory store round-trips the snapshot', async () => {
    const store = createMemoryBestieStore({
      catalogue: smallCatalogue(), members: [{ id: 'm1', home_area: 'Dubai Marina' }],
      offers: [offer], placeCards: new Map([['p1', card]]),
    })
    await store.recordPlan({
      memberId: 'm1', planDate: '2026-11-16', at: NOV.toISOString(),
      checkIn: { energy: 'steady', time_min: 120, budget_aed: 250, goal: null, focus: null, city: 'dubai', area: 'Dubai Marina' },
      suggestions: [{
        catalogue_item_id: 'cat-reformer', pillar: 'move', is_light: false, is_new_for_you: false, reason: 'r', engine_version: LEGACY_ENGINE_VERSION,
        cost_aed: 140, activity_min: 50, travel_min: 20, place_scope: 'nearby', places_shown: ['p1', 'p2'],
      }],
    })
    const s = (await store.activePlan('m1', '2026-11-16'))!.suggestions[0]
    expect([s.cost_aed, s.activity_min, s.travel_min, s.place_scope, s.places_shown]).toEqual([140, 50, 20, 'nearby', ['p1', 'p2']])
    expect(await store.placeOffers('dubai')).toEqual([offer])
    expect((await store.placeCards(['p1', 'nope'])).get('p1')).toEqual(card)
    expect((await store.placeCards(['nope'])).size).toBe(0)
  })
})

describe('bestie-10: places near her', () => {
  const FRESH = '2026-11-10T06:00:00.000Z'
  const MARINA = { lat: 25.08, lng: 55.14 }
  /** A venue due north of the Dubai Marina centre: 0.01 degrees is about 1.1 km. */
  const offer = (placeId: string, slug: string, name: string, dLat: number, priceMaxAed: number, durationMin: number | null = null): PlaceOffer => ({
    placeId, catalogueItemId: `cat-${slug}`, name, area: 'Dubai Marina', lat: MARINA.lat + dLat, lng: MARINA.lng,
    googlePlaceId: `g-${placeId}`, priceMaxAed, durationMin, priceCheckedAt: FRESH,
  })
  const REFORMER = [
    offer('r3', 'reformer', 'Balance Lab', 0.02, 170, 55),
    offer('r1', 'reformer', 'Core Studio', 0.005, 190, 45),
    offer('r4', 'reformer', 'Zen Reformer', 0.03, 200),
    offer('r2', 'reformer', 'Align Reformer', 0.01, 180),
    offer('r5', 'reformer', 'Far Away', 0.2, 100), // about 22 km: not near her
  ]
  // In the small catalogue brunch never shares a plan with reformer; the glow bowl is the other place activity that does.
  const BOWL = [offer('w1', 'bowl', 'Acai Corner', -0.004, 95), offer('w2', 'bowl', 'Green Bowl', -0.012, 60)]
  const SAUNA = [offer('s1', 'sauna', 'Heat House', 0.006, 150, 40), offer('s2', 'sauna', 'Steam Room', 0.012, 140)]

  function placesStore(offers: PlaceOffer[]) {
    const cards = new Map<string, PlaceCard>(offers.map((o) => [o.placeId, { name: o.name, area: o.area, lat: o.lat, lng: o.lng, googlePlaceId: o.googlePlaceId }]))
    const store = createMemoryBestieStore({ catalogue: smallCatalogue(), members: [{ id: 'm1', home_area: 'Dubai Marina' }], offers, placeCards: cards })
    return { store, cards }
  }
  const GLOW = { energy: 'steady', minutes: 180, budgetAed: 300, goal: 'glow' }
  const reformerOf = (p: DayPlan) => p.suggestions.find((s) => s.slug === 'reformer')

  it('a reformer plan near the Marina lists up to three venues nearest first', async () => {
    const { store } = placesStore(REFORMER)
    const p = await plan(store, GLOW)
    const s = reformerOf(p)!
    expect(s).toBeTruthy()
    expect(s.placeScope).toBe('nearby')
    expect(s.places.map((x) => x.name)).toEqual(['Core Studio', 'Align Reformer', 'Balance Lab'])
    expect(s.places.map((x) => x.km)).toEqual([...s.places.map((x) => x.km)].sort((a, b) => a - b))
    expect(s.places[0]).toEqual({ id: 'r1', name: 'Core Studio', area: 'Dubai Marina', km: 0.6, mapsUrl: mapsUrl({ name: 'Core Studio', googlePlaceId: 'g-r1', lat: 25.085, lng: 55.14 }) })
    expect(s.minutes).toBe(45) // the anchor's own minutes, not the catalogue's 50
    expect(s.costAed).toBe(190)
    expect(s.travelMin).toBe(2 * travelMin(0.6))
    expect(s.searchUrl).toBeNull()
    const row = store.suggestions.find((x) => x.id === s.id)!
    expect([row.cost_aed, row.activity_min, row.travel_min, row.place_scope, row.places_shown]).toEqual([190, 45, 20, 'nearby', ['r1', 'r2', 'r3']])
    for (const other of p.suggestions.filter((x) => x.id !== s.id && x.placeScope === null)) {
      const r = store.suggestions.find((x) => x.id === other.id)!
      expect([r.cost_aed, r.activity_min, r.travel_min, r.place_scope, r.places_shown], other.slug).toEqual([null, null, null, null, null])
      expect(other.places).toEqual([])
      expect(other.travelMin).toBe(0)
    }
  })

  it('the plan total from snapshots never passes her budget, with two place activities', async () => {
    const { store } = placesStore([...REFORMER, ...BOWL])
    const p = await plan(store, { ...GLOW, budgetAed: 250 })
    const reformer = reformerOf(p)!, bowl = p.suggestions.find((s) => s.slug === 'bowl')!
    expect(reformer && bowl).toBeTruthy()
    expect(totalCost(p)).toBeLessThanOrEqual(250)
    expect(p.suggestions.reduce((t, s) => t + s.minutes + s.travelMin, 0)).toBeLessThanOrEqual(180)
    expect(reformer.places.length).toBeGreaterThanOrEqual(1)
    expect(bowl.places.length).toBeGreaterThanOrEqual(1)
    // Reformer (Move) is cut first and takes the nearest studio; the bowl gets what is left, so the nearer 95 bowl is left out.
    expect([reformer.costAed, bowl.costAed]).toEqual([190, 60])
    expect(bowl.places.map((x) => x.name)).toEqual(['Green Bowl'])
  })

  it('venues exist but none fits her budget: the activity is not picked', async () => {
    const dear = REFORMER.map((o) => ({ ...o, priceMaxAed: Math.max(140, o.priceMaxAed) }))
    expect(reformerOf(await plan(placesStore(dear).store, { ...GLOW, budgetAed: 50 }))).toBeUndefined()
    // Her 300 would hold the catalogue's 200, but every venue near her costs more.
    const dearer = REFORMER.map((o) => ({ ...o, priceMaxAed: 310 }))
    expect(reformerOf(await plan(placesStore(REFORMER).store, GLOW))).toBeTruthy()
    expect(reformerOf(await plan(placesStore(dearer).store, GLOW))).toBeUndefined()
  })

  it('no fresh venue near her: scope none with a search link', async () => {
    const { store } = placesStore(REFORMER)
    const p = await plan(store, { ...GLOW, area: 'Mirdif' })
    const s = reformerOf(p)!
    expect(s).toBeTruthy()
    expect(s.placeScope).toBe('none')
    expect(s.places).toEqual([])
    expect(s.travelMin).toBe(0)
    expect([s.minutes, s.costAed]).toEqual([50, 200]) // the catalogue's
    expect(s.searchUrl).toContain('Reformer%20Pilates%20near%20Mirdif')
    const row = store.suggestions.find((x) => x.id === s.id)!
    expect([row.cost_aed, row.activity_min, row.travel_min, row.place_scope, row.places_shown]).toEqual([200, 50, 0, 'none', []])
    // A stale price counts as no venue too.
    const stale = placesStore(REFORMER.map((o) => ({ ...o, priceCheckedAt: '2026-08-01T00:00:00.000Z' })))
    expect(reformerOf(await plan(stale.store, GLOW))?.placeScope).toBe('none')
  })

  it('the time gate uses activity minutes, not travel', async () => {
    const { store } = placesStore(REFORMER)
    const s = reformerOf(await plan(store, GLOW))!
    expect(s.readyAt).toBe(new Date(NOV.getTime() + 45 * 60_000).toISOString())
    const early = await complete(store, MEMBER, s.id, {}, new Date(NOV.getTime() + 44 * 60_000))
    expect(early).toEqual({ outcome: 'tooSoon', readyAt: s.readyAt })
    expect((await complete(store, MEMBER, s.id, {}, new Date(NOV.getTime() + 45 * 60_000), () => 0.99)).outcome).toBe('planned')
  })

  it('a completed place Suggestion adds its activity minutes to the ring, never the catalogue minutes or travel', async () => {
    const { store } = placesStore(REFORMER)
    const s = reformerOf(await plan(store, GLOW))!
    expect([s.minutes, s.travelMin]).toEqual([45, 20]) // the catalogue says 50
    const at = new Date(NOV.getTime() + 45 * 60_000)
    expect((await complete(store, MEMBER, s.id, {}, at, () => 0.99)).outcome).toBe('planned')
    const dayStart = new Date('2026-11-15T20:00:00Z'), dayEnd = new Date('2026-11-16T20:00:00Z')
    expect(await store.todayMinutes('m1', dayStart, dayEnd)).toBe(45)
    expect(await store.minutesSince('m1', dayStart)).toBe(45)
  })

  it('a place activity fits when any venue near her fits, charged at the cheapest that does', async () => {
    // Reviewer's case: A is cheaper but 60 + 20 travel = 80 minutes; B costs 180 and 45 + 20 = 65 fits her 70.
    const ab = [offer('A', 'reformer', 'Venue A', 0.009, 150, 60), offer('B', 'reformer', 'Venue B', 0.0095, 180, 45)]
    // Only reformer and the light versions for Move, so nothing else takes the Pillar.
    const catalogue = smallCatalogue().filter((i) => !i.pillars.includes('move') || i.light || i.slug === 'reformer')
    const cards = new Map<string, PlaceCard>(ab.map((o) => [o.placeId, { name: o.name, area: o.area, lat: o.lat, lng: o.lng, googlePlaceId: o.googlePlaceId }]))
    const store = createMemoryBestieStore({ catalogue, members: [{ id: 'm1', home_area: 'Dubai Marina' }], offers: ab, placeCards: cards })
    const p = await plan(store, { energy: 'steady', minutes: 70, budgetAed: 200, goal: 'glow' })
    const s = reformerOf(p)!
    expect(s).toBeTruthy()
    expect([s.costAed, s.minutes, s.travelMin]).toEqual([180, 45, 20])
    expect(s.places.map((x) => x.name)).toEqual(['Venue B'])
    expect(totalCost(p)).toBeLessThanOrEqual(200)
    expect(p.suggestions.reduce((t, x) => t + x.minutes + x.travelMin, 0)).toBeLessThanOrEqual(70)
  })

  it('every venue shown has closed since: the card falls back to the search link', async () => {
    const { store, cards } = placesStore(REFORMER)
    expect(reformerOf(await plan(store, GLOW))!.searchUrl).toBeNull()
    cards.clear()
    const later = reformerOf((await todayPlan(store, MEMBER, new Date(NOV.getTime() + 600_000)))!)!
    expect([later.places, later.placeScope]).toEqual([[], 'nearby'])
    expect(later.searchUrl).toContain('Reformer%20Pilates%20near%20Dubai%20Marina')
  })

  it('a venue closed after planning drops from the card, the snapshot stays', async () => {
    const { store, cards } = placesStore(REFORMER)
    const s = reformerOf(await plan(store, GLOW))!
    cards.delete('r2')
    const later = reformerOf((await todayPlan(store, MEMBER, new Date(NOV.getTime() + 600_000)))!)!
    expect(later.places.map((x) => x.name)).toEqual(['Core Studio', 'Balance Lab'])
    expect([later.costAed, later.minutes, later.travelMin, later.placeScope]).toEqual([s.costAed, s.minutes, s.travelMin, 'nearby'])
  })

  it('an older Suggestion without a snapshot still shows, with the catalogue numbers', async () => {
    const store = createMemoryBestieStore({ catalogue: smallCatalogue(), members: [{ id: 'm1', home_area: 'Dubai Marina' }] })
    await store.recordPlan({
      memberId: 'm1', planDate: '2026-11-16', at: NOV.toISOString(),
      checkIn: { energy: 'steady', time_min: 120, budget_aed: 250, goal: null, focus: null, city: 'dubai', area: 'Dubai Marina' },
      suggestions: [{ catalogue_item_id: 'cat-reformer', pillar: 'move', is_light: false, is_new_for_you: false, reason: 'r', engine_version: 'bestie-9' }],
    })
    const s = (await todayPlan(store, MEMBER, NOV))!.suggestions[0]
    expect([s.minutes, s.costAed, s.places, s.placeScope, s.travelMin, s.searchUrl]).toEqual([50, 200, [], null, 0, null])
    expect(s.readyAt).toBe(new Date(NOV.getTime() + 50 * 60_000).toISOString())
  })

  it('swap picks carry their own shortlist', async () => {
    const { store } = placesStore([...REFORMER, ...SAUNA])
    const p = await plan(store, GLOW)
    const s = reformerOf(p)!
    const o = await swapOptions(store, MEMBER, s.id, NOV)
    if (o.outcome !== 'options') throw new Error(o.outcome)
    const sauna = o.options.find((x) => x.slug === 'sauna')!
    expect(sauna).toBeTruthy()
    // The option shows what the card will show once she picks it: the nearest venue that fits (Heat House).
    expect([sauna.minutes, sauna.costAed]).toEqual([40, 150])
    const r = await swapSuggestion(store, MEMBER, s.id, sauna.catalogueItemId, NOV)
    if (r.outcome !== 'planned') throw new Error(r.outcome)
    const y = r.plan.suggestions.find((x) => x.slug === 'sauna')!
    expect(y.placeScope).toBe('nearby')
    expect(y.places.map((x) => x.name)).toEqual(['Heat House', 'Steam Room'])
    expect([y.costAed, y.minutes, y.travelMin]).toEqual([150, 40, 20]) // the nearest that fits is the anchor
    expect([y.minutes, y.costAed]).toEqual([sauna.minutes, sauna.costAed]) // the same numbers she saw in the list
    const row = store.suggestions.find((x) => x.id === y.id)!
    expect([row.cost_aed, row.activity_min, row.travel_min, row.place_scope, row.places_shown]).toEqual([150, 40, 20, 'nearby', ['s1', 's2']])
    // The ones she passed on were never shown, so they carry no shortlist.
    for (const x of store.suggestions.filter((q) => q.outcome === 'not_picked')) expect(x.place_scope ?? null).toBeNull()
    expect(totalCost(r.plan)).toBeLessThanOrEqual(300)
  })
})

describe('taps and "Where did you go?"', () => {
  const P1 = '00000000-0000-4000-8000-0000000000a1', P2 = '00000000-0000-4000-8000-0000000000a2', P9 = '00000000-0000-4000-8000-0000000000a9'
  const PLAN_DATE = '2026-11-16'
  function seeded() {
    const store = createMemoryBestieStore({
      catalogue: smallCatalogue(),
      members: [{ id: 'm1', home_area: 'Dubai Marina' }, { id: 'm2', home_area: 'Dubai Marina' }],
    })
    return store
  }
  const mkSuggestion = (placeScope: 'nearby' | 'none', shown: string[]) => ({
    catalogue_item_id: 'cat-reformer', pillar: 'move' as const, is_light: false, is_new_for_you: false, reason: 'r', engine_version: LEGACY_ENGINE_VERSION,
    cost_aed: 140, activity_min: 50, travel_min: 20, place_scope: placeScope, places_shown: shown,
  })
  async function planFor(store: ReturnType<typeof seeded>, memberId: string, placeScope: 'nearby' | 'none', shown: string[]) {
    const p = await store.recordPlan({
      memberId, planDate: PLAN_DATE, at: NOV.toISOString(),
      checkIn: { energy: 'steady', time_min: 120, budget_aed: 250, goal: null, focus: null, city: 'dubai', area: 'Dubai Marina' },
      suggestions: [mkSuggestion(placeScope, shown)],
    })
    return p.suggestions[0].id
  }
  const tick = async (store: ReturnType<typeof seeded>, memberId: string, suggestionId: string, at = NOV.toISOString()) =>
    (await store.recordCompletion({ memberId, suggestionId, proofKind: 'tick', reflection: null, at, day: dubaiDayBounds(new Date(at)) }, () => EARNS_NOTHING))!
  const taps = (store: ReturnType<typeof seeded>) => store.placeTaps

  it('a tap on a shortlisted venue is saved', async () => {
    const store = seeded()
    const sid = await planFor(store, 'm1', 'nearby', [P1, P2])
    expect(await tapPlace(store, MEMBER, sid, { placeId: P2 }, NOV)).toEqual({ outcome: 'saved' })
    expect(taps(store)).toEqual([{ suggestion_id: sid, member_id: 'm1', place_id: P2, tapped_at: NOV.toISOString() }])
  })

  it("a tap on a venue not shown, or on her friend's Suggestion, is notFound and writes nothing", async () => {
    const store = seeded()
    const mine = await planFor(store, 'm1', 'nearby', [P1])
    const hers = await planFor(store, 'm2', 'nearby', [P9])
    expect(await tapPlace(store, MEMBER, mine, { placeId: P9 }, NOV)).toEqual({ outcome: 'notFound' })
    expect(await tapPlace(store, MEMBER, hers, { placeId: P9 }, NOV)).toEqual({ outcome: 'notFound' })
    expect(await tapPlace(store, MEMBER, 'nope', { placeId: P1 }, NOV)).toEqual({ outcome: 'notFound' })
    expect(await tapPlace(store, { id: 'stranger' }, mine, { placeId: P1 }, NOV)).toEqual({ outcome: 'notJoined' })
    expect(await tapPlace(store, MEMBER, mine, { placeId: 5 }, NOV)).toEqual({ outcome: 'notFound' })
    expect(await tapPlace(store, MEMBER, mine, undefined, NOV)).toEqual({ outcome: 'notFound' })
    expect(taps(store)).toEqual([])
  })

  it('a placeId that is not a UUID is notFound before the store is touched', async () => {
    const store = seeded()
    const mine = await planFor(store, 'm1', 'nearby', [P1])
    for (const placeId of ['p1', 'not-a-uuid', '', P1 + 'x'])
      expect(await tapPlace(store, MEMBER, mine, { placeId }, NOV), placeId).toEqual({ outcome: 'notFound' })
    expect(taps(store)).toEqual([])
  })

  it('a search tap (no venue) is saved for any place Suggestion, and refused with no scope', async () => {
    const store = seeded()
    const none = await planFor(store, 'm1', 'none', [])
    expect(await tapPlace(store, MEMBER, none, { placeId: null }, NOV)).toEqual({ outcome: 'saved' })
    expect(taps(store)).toHaveLength(1)
    expect(taps(store)[0].place_id).toBeNull()
    // Every shown venue has closed: the card shows the search link, so that tap is saved too.
    const nearby = await planFor(store, 'm1', 'nearby', [P1])
    expect(await tapPlace(store, MEMBER, nearby, { placeId: null }, NOV)).toEqual({ outcome: 'saved' })
    // A Suggestion with no place scope at all (an older plan) has no search link.
    const old = (await store.recordPlan({
      memberId: 'm1', planDate: '2026-11-15', at: NOV.toISOString(),
      checkIn: { energy: 'steady', time_min: 120, budget_aed: 250, goal: null, focus: null, city: 'dubai', area: 'Dubai Marina' },
      suggestions: [{ catalogue_item_id: 'cat-reformer', pillar: 'move', is_light: false, is_new_for_you: false, reason: 'r', engine_version: 'bestie-9' }],
    })).suggestions[0].id
    expect(await tapPlace(store, MEMBER, old, { placeId: null }, NOV)).toEqual({ outcome: 'notFound' })
    expect(taps(store)).toHaveLength(2)
  })

  it('where did you go saves a shown venue, elsewhere, or clears', async () => {
    const store = seeded()
    const sid = await planFor(store, 'm1', 'nearby', [P1, P2])
    const cid = await tick(store, 'm1', sid)
    const went = () => { const c = store.completions.find((x) => x.id === cid)!; return [c.went_place_id ?? null, c.went_elsewhere ?? false] }
    expect(await wentTo(store, MEMBER, cid, { placeId: P2 }, NOV)).toEqual({ outcome: 'saved' })
    expect(went()).toEqual([P2, false])
    expect(await wentTo(store, MEMBER, cid, { elsewhere: true }, NOV)).toEqual({ outcome: 'saved' })
    expect(went()).toEqual([null, true])
    expect(await wentTo(store, MEMBER, cid, { placeId: P1 }, NOV)).toEqual({ outcome: 'saved' })
    expect(went()).toEqual([P1, false])
    expect(await wentTo(store, MEMBER, cid, { clear: true }, NOV)).toEqual({ outcome: 'saved' })
    expect(went()).toEqual([null, false])
  })

  it('her saved answer comes back with the plan, so a reload shows it', async () => {
    const store = seeded()
    const sid = await planFor(store, 'm1', 'nearby', [P1, P2])
    const cid = await tick(store, 'm1', sid)
    const saved = async () => (await store.activePlan('m1', PLAN_DATE))!.completions.find((c) => c.id === cid)!.went
    expect(await saved()).toBeNull()
    await wentTo(store, MEMBER, cid, { placeId: P2 }, NOV)
    expect(await saved()).toBe(P2)
    await wentTo(store, MEMBER, cid, { elsewhere: true }, NOV)
    expect(await saved()).toBe('elsewhere')
    await wentTo(store, MEMBER, cid, { clear: true }, NOV)
    expect(await saved()).toBeNull()
  })

  it('anything but exactly one answer is invalid', async () => {
    const store = seeded()
    const cid = await tick(store, 'm1', await planFor(store, 'm1', 'nearby', [P1]))
    for (const raw of [null, undefined, P1, {}, { placeId: '' }, { placeId: 4 }, { elsewhere: false }, { clear: false }, { elsewhere: true, clear: true }, { placeId: P1, elsewhere: true }])
      expect(await wentTo(store, MEMBER, cid, raw, NOV), JSON.stringify(raw)).toEqual({ outcome: 'invalid' })
    expect(await wentTo(store, { id: 'stranger' }, cid, { clear: true }, NOV)).toEqual({ outcome: 'notJoined' })
  })

  it('a placeId that is not a UUID is invalid and writes nothing', async () => {
    const store = seeded()
    const cid = await tick(store, 'm1', await planFor(store, 'm1', 'nearby', [P1]))
    for (const placeId of ['p1', 'not-a-uuid', P1 + 'x'])
      expect(await wentTo(store, MEMBER, cid, { placeId }, NOV), placeId).toEqual({ outcome: 'invalid' })
    expect(store.completions.every((c) => !c.went_place_id && !c.went_elsewhere)).toBe(true)
  })

  it('a place not shown is notFound', async () => {
    const store = seeded()
    const cid = await tick(store, 'm1', await planFor(store, 'm1', 'nearby', [P1]))
    const other = await tick(store, 'm2', await planFor(store, 'm2', 'nearby', [P1]))
    expect(await wentTo(store, MEMBER, cid, { placeId: P9 }, NOV)).toEqual({ outcome: 'notFound' })
    expect(await wentTo(store, MEMBER, other, { placeId: P1 }, NOV)).toEqual({ outcome: 'notFound' })
    expect(await wentTo(store, MEMBER, 'nope', { elsewhere: true }, NOV)).toEqual({ outcome: 'notFound' })
    expect(store.completions.every((c) => !c.went_place_id && !c.went_elsewhere)).toBe(true)
  })

  it('after undo and a new tick she can answer again', async () => {
    const store = seeded()
    const sid = await planFor(store, 'm1', 'nearby', [P1])
    const first = await tick(store, 'm1', sid)
    await wentTo(store, MEMBER, first, { placeId: P1 }, NOV)
    const undone = await undoCompletion(store, createMemoryPhotoStore(), MEMBER, first, new Date(NOV.getTime() + 60_000))
    expect(undone.outcome).toBe('planned')
    // Undo clears nothing else, and an undone Completion takes no more answers.
    expect(store.completions.find((c) => c.id === first)!.went_place_id).toBe(P1)
    expect(await wentTo(store, MEMBER, first, { elsewhere: true }, NOV)).toEqual({ outcome: 'notFound' })
    const second = await tick(store, 'm1', sid, new Date(NOV.getTime() + 120_000).toISOString())
    expect(second).not.toBe(first)
    expect(await wentTo(store, MEMBER, second, { elsewhere: true }, NOV)).toEqual({ outcome: 'saved' })
    expect(store.completions.find((c) => c.id === second)!.went_elsewhere).toBe(true)
    expect(store.completions.find((c) => c.id === first)!.went_elsewhere ?? false).toBe(false)
  })
})
