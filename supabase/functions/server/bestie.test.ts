import { describe, expect, it } from 'vitest'
import { checkIn, todayPlan, createMemoryBestieStore, BESTIE_ENGINE_VERSION, why, type DayPlan } from './bestie'
import { smallCatalogue } from './testCatalogue'
import { sunsetAt } from './morning'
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
      expect(s.engine_version).toBe(BESTIE_ENGINE_VERSION)
      expect(s.reason).toBeTruthy()
    }
    expect(BESTIE_ENGINE_VERSION).toBe('bestie-9')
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
      checkIn: { energy: 'steady', time_min: 120, budget_aed: 250, goal: null, city: 'dubai', area: 'Dubai Marina' },
      suggestions: [{
        catalogue_item_id: 'cat-reformer', pillar: 'move', is_light: false, is_new_for_you: false, reason: 'r', engine_version: BESTIE_ENGINE_VERSION,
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
