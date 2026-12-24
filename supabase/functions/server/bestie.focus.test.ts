/** A Check-in with focus (bestie-11): Bestie plans the Pillars she picked, through the module with the in-memory store. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  BESTIE_ENGINE_VERSION, LEGACY_ENGINE_VERSION, checkIn, chooseSuggestion, complete, createMemoryBestieStore, createMemoryPhotoStore, firstBreathDone, firstBreathStart,
  leaningPillar, needsReflection, personalWeight, reflect, restOf, skipSuggestion, swapOptions, swapSuggestion, todayPlan, undoCompletion, why,
  type CatalogueItem, type DayPlan, type HistoryRow, type Outcome, type PlaceCard, type SuggestionView,
} from './bestie'
import { CATALOGUE_SEED, FIRST_BREATH_ITEM, type Pillar } from './catalogueSeed'
import type { PlaceOffer } from './placesNearby'
import { seed10Catalogue } from './testCatalogue'

const MEMBER = { id: 'm1' }
const DAY0 = Date.UTC(2026, 10, 16, 5) // 09:00 in Dubai
const day = (n: number, minutes = 0) => new Date(DAY0 + n * 86_400_000 + minutes * 60_000)
const date = (n: number) => day(n).toISOString().slice(0, 10)
const NOW = day(0)

const fullCatalogue = (): CatalogueItem[] => [...CATALOGUE_SEED, FIRST_BREATH_ITEM].map((i) => ({ ...i, id: `cat-${i.slug}` }))
const only = (...slugs: string[]) => fullCatalogue().filter((i) => slugs.includes(i.slug))
/** A made-up item: free, 20 minutes, at home, any energy. */
const item = (slug: string, pillar: Pillar, over: Partial<CatalogueItem> = {}): CatalogueItem => ({
  id: `cat-${slug}`, slug, title: slug, pillars: [pillar], kind: 'test', costAed: 0, durationMin: 20, energyFit: ['low', 'steady', 'high'], goals: [],
  outdoor: false, light: false, fallback: false, needsPlace: false, intensity: 1, timeNote: null, endsOn: null, ...over,
})

const setup = (catalogue = fullCatalogue(), offers: PlaceOffer[] = [], area = 'Dubai Marina') => createMemoryBestieStore({
  catalogue, members: [{ id: 'm1', home_area: area }], offers,
  placeCards: new Map<string, PlaceCard>(offers.map((o) => [o.placeId, { name: o.name, area: o.area, lat: o.lat, lng: o.lng, googlePlaceId: null }])),
})
type Store = ReturnType<typeof setup>

async function plan(store: Store, input: Record<string, unknown>, now = NOW): Promise<DayPlan> {
  const r = await checkIn(store, MEMBER, { energy: 'steady', minutes: 60, budgetAed: 200, ...input }, now)
  if (r.outcome !== 'planned') throw new Error(JSON.stringify(r))
  return r.plan
}
async function tick(store: Store, id: string, now: Date, proof: { reflection?: string } = {}) {
  const r = await complete(store, MEMBER, id, proof, now, () => 0.99)
  if (r.outcome !== 'planned') throw new Error(JSON.stringify(r))
  return r
}
const reload = async (store: Store, now = NOW) => (await todayPlan(store, MEMBER, now))!
const slugs = (views: { slug: string }[]) => views.map((s) => s.slug)
const rowOf = (store: Store, s: { id: string }) => store.suggestions.find((x) => x.id === s.id)!
/** The view logs every retired item it leaves out; that is expected here. */
const retire = (store: Store, ...gone: string[]) => {
  vi.spyOn(console, 'log').mockImplementation(() => {})
  const all = store.catalogue
  store.catalogue = async (city) => (await all(city)).filter((i) => !gone.includes(i.slug))
}
/** An earlier day's plan with one Suggestion of `slug`, left with `outcome`. */
async function past(store: Store, n: number, slug: string, outcome: Outcome, choiceRank: number | null = null) {
  const at = day(n)
  const stored = await store.recordPlan({
    memberId: 'm1', planDate: date(n), at: at.toISOString(),
    checkIn: { energy: 'steady', time_min: 60, budget_aed: 0, goal: null, focus: null, city: 'dubai', area: 'Dubai Marina' },
    suggestions: [{ catalogue_item_id: `cat-${slug}`, pillar: 'move', is_light: false, is_new_for_you: false, reason: 'r', engine_version: 'x', choice_rank: choiceRank }],
  })
  rowOf(store, stored.suggestions[0]).outcome = outcome
}
/** A venue due north of the Dubai Marina centre: 0.01 degrees is about 1.1 km. */
const offer = (placeId: string, slug: string, dLat: number, priceMaxAed: number): PlaceOffer => ({
  placeId, catalogueItemId: `cat-${slug}`, name: placeId, area: 'Dubai Marina', lat: 25.08 + dLat, lng: 55.14, googlePlaceId: null,
  priceMaxAed, durationMin: null, priceCheckedAt: '2026-11-10T06:00:00.000Z',
})

afterEach(() => { vi.restoreAllMocks() })

describe('what she may pick', () => {
  it.each([[[]], [['move', 'move']], [['rest']], ['move'], [['move', 'meal', 'mindset', 'meet_up', 'move']], [[null]]])('%j is refused', async (focus) => {
    expect(await checkIn(setup(), MEMBER, { energy: 'steady', minutes: 60, budgetAed: 0, focus }, NOW)).toEqual({ outcome: 'invalid', message: 'Please pick at least one.' })
  })

  it('one to four Pillars are kept in the order she tapped them, and her goal is not', async () => {
    const store = setup()
    const p = await plan(store, { focus: ['meet_up', 'move'], goal: 'glow' })
    expect(store.checkIns[0]).toMatchObject({ focus: ['meet_up', 'move'], goal: null })
    expect(p.checkIn.focus).toEqual(['meet_up', 'move'])
    expect((await reload(store)).checkIn.focus).toEqual(['meet_up', 'move'])
    expect((await plan(setup(), { focus: ['meal', 'mindset', 'move', 'meet_up'], minutes: 240 })).suggestions).toHaveLength(4)
  })
})

describe('without focus, nothing changes', () => {
  it('the old label, no choices, no note', async () => {
    expect([BESTIE_ENGINE_VERSION, LEGACY_ENGINE_VERSION]).toEqual(['bestie-11', 'bestie-10'])
    for (const input of [{ goal: 'connect' }, { goal: 'connect', focus: null }]) {
      const store = setup()
      const p = await plan(store, { ...input, minutes: 120 })
      expect(p).toMatchObject({ engineVersion: 'bestie-10', choices: [], note: null, checkIn: { focus: null, goal: 'connect' } })
      expect(store.suggestions.every((s) => s.engine_version === 'bestie-10' && s.outcome === 'shown' && s.choice_rank === null)).toBe(true)
      expect(p.suggestions.map((s) => s.pillar)).toEqual(p.suggestions.map((s) => s.pillars[0]))
    }
  })

  it('its swap and its first breath keep the old label too, and a focus plan has the new one', async () => {
    for (const [focus, label] of [[null, 'bestie-10'], [['move', 'meal'], 'bestie-11']] as const) {
      const store = setup()
      const p = await plan(store, { focus, minutes: 120 })
      const target = p.suggestions.find((s) => s.pillars.includes('move'))!
      const o = await swapOptions(store, MEMBER, target.id, NOW)
      if (o.outcome !== 'options') throw new Error(o.outcome)
      await swapSuggestion(store, MEMBER, target.id, o.options[0].catalogueItemId, NOW)
      await firstBreathStart(store, MEMBER, NOW)
      expect((await firstBreathDone(store, MEMBER, day(0, 2), () => 0.99)).outcome).toBe('planned')
      expect([...new Set(store.suggestions.map((s) => s.engine_version))]).toEqual([label])
    }
  })
})

describe('one Pillar: a pick and up to two more choices', () => {
  const OFFERS = [
    offer('bowl-near', 'bowl', 0.004, 90), offer('bowl-far', 'bowl', 0.02, 60),
    offer('juice-near', 'juice', 0.005, 40), offer('brunch-near', 'brunch', 0.006, 150), offer('lunch-near', 'lunch', 0.006, 190),
  ]
  it('the pick is shown with rank 1, the others wait with ranks 2 and 3, all from the same moment', async () => {
    const store = setup(fullCatalogue(), OFFERS)
    const p = await plan(store, { focus: ['meal'], minutes: 120 })
    expect(p.suggestions).toHaveLength(1)
    expect(p.choices).toHaveLength(2)
    expect([...p.suggestions, ...p.choices].map((s) => [rowOf(store, s).choice_rank, rowOf(store, s).outcome])).toEqual([[1, 'shown'], [2, 'not_picked'], [3, 'not_picked']])
    expect([...new Set(store.suggestions.map((s) => s.created_at))]).toEqual([NOW.toISOString()])
    expect(p.engineVersion).toBe('bestie-11')
    expect(await reload(store)).toEqual(p)
  })

  it('each has its own venues, cut as if it were alone in the plan', async () => {
    const store = setup(fullCatalogue(), OFFERS)
    const p = await plan(store, { focus: ['meal'], minutes: 120 })
    const all = [...p.suggestions, ...p.choices]
    const placed = all.filter((s) => s.placeScope === 'nearby')
    expect(placed.length).toBeGreaterThanOrEqual(2)
    // Together they would pass her budget; each alone fits it.
    expect(placed.reduce((t, s) => t + s.costAed, 0)).toBeGreaterThan(200)
    for (const s of all) {
      expect(s.costAed).toBeLessThanOrEqual(200)
      expect(s.minutes + s.travelMin).toBeLessThanOrEqual(120)
      const lone = await plan(setup(only(s.slug), OFFERS), { focus: ['meal'], minutes: 120 })
      expect([s.places, s.costAed, s.travelMin]).toEqual([lone.suggestions[0].places, lone.suggestions[0].costAed, lone.suggestions[0].travelMin])
    }
  })

  it('the choices go once the pick is ticked, and come back when the tick is undone', async () => {
    const store = setup()
    const p = await plan(store, { focus: ['meal'] })
    const done = await tick(store, p.suggestions[0].id, day(0, 90))
    expect(done.plan.choices).toEqual([])
    expect(done.plan.ring.closed).toBe(true)
    const undone = await undoCompletion(store, createMemoryPhotoStore(), MEMBER, done.plan.suggestions[0].done!.completionId, day(0, 91))
    if (undone.outcome !== 'planned') throw new Error(undone.outcome)
    expect(undone.plan.choices).toEqual(p.choices)
  })

  it('the choices go when the pick is skipped or swapped away', async () => {
    const skipped = setup()
    const p = await plan(skipped, { focus: ['meal'] })
    const r = await skipSuggestion(skipped, MEMBER, p.suggestions[0].id, NOW)
    expect(r).toMatchObject({ outcome: 'planned', plan: { suggestions: [], choices: [], note: null, ring: { closed: false } } })

    const swapped = setup()
    const q = await plan(swapped, { focus: ['meal'] })
    const o = await swapOptions(swapped, MEMBER, q.suggestions[0].id, NOW)
    if (o.outcome !== 'options') throw new Error(o.outcome)
    const s = await swapSuggestion(swapped, MEMBER, q.suggestions[0].id, o.options[0].catalogueItemId, NOW)
    expect(s).toMatchObject({ outcome: 'planned', plan: { choices: [], note: null } })
  })

  it('when the pick is retired during the day, the choices stand alone; a retired choice drops out', async () => {
    const store = setup()
    const p = await plan(store, { focus: ['meal'] })
    retire(store, p.suggestions[0].slug)
    expect(await reload(store)).toMatchObject({ suggestions: [], note: null, engineVersion: 'bestie-11' })
    expect(slugs((await reload(store)).choices)).toEqual(slugs(p.choices))
    retire(store, p.choices[0].slug)
    expect(slugs((await reload(store)).choices)).toEqual([p.choices[1].slug])
  })

  it('the choices come in rank order, whatever order the store gives the rows', async () => {
    const store = setup()
    const p = await plan(store, { focus: ['meal'] })
    store.suggestions.reverse()
    expect(slugs((await reload(store)).choices)).toEqual(slugs(p.choices))
  })

  it('Meet alone takes what also covers another Pillar, and files it under Meet', async () => {
    const store = setup(only('runclub'))
    const p = await plan(store, { focus: ['meet_up'] })
    expect(p.suggestions.map((s) => [s.slug, s.pillar, s.pillars])).toEqual([['runclub', 'meet_up', ['move', 'meet_up']]])
    expect(rowOf(store, p.suggestions[0]).pillar).toBe('meet_up')
    expect(p.note).toBeNull()
    // So is what she swaps it for.
    const two = setup(only('runclub', 'friendwalk'))
    const q = await plan(two, { focus: ['meet_up'] })
    two.suggestions.splice(1) // the other one was not among her choices
    const o = await swapOptions(two, MEMBER, q.suggestions[0].id, NOW)
    if (o.outcome !== 'options') throw new Error(o.outcome)
    const s = await swapSuggestion(two, MEMBER, q.suggestions[0].id, o.options[0].catalogueItemId, NOW)
    expect(s).toMatchObject({ outcome: 'planned', plan: { suggestions: [{ pillars: ['move', 'meet_up'], pillar: 'meet_up' }] } })
  })
})

describe('two or more Pillars: a card for each', () => {
  it('stored and shown in Pillar order, with no choices and no ranks', async () => {
    const store = setup()
    const p = await plan(store, { focus: ['meet_up', 'mindset', 'move'], minutes: 120 })
    expect(p.suggestions.map((s) => s.pillar)).toEqual(['move', 'mindset', 'meet_up'])
    expect(store.suggestions.map((s) => s.pillar)).toEqual(['move', 'mindset', 'meet_up'])
    expect(store.suggestions.every((s) => s.choice_rank === null)).toBe(true)
    expect([p.choices, p.note]).toEqual([[], null])
  })

  it('works on the Catalogue as it is before the second migration', async () => {
    const p = await plan(setup(seed10Catalogue()), { focus: ['move', 'mindset', 'meet_up'], minutes: 240, budgetAed: 500 })
    expect(p.suggestions.flatMap((s) => s.pillars).sort()).toEqual(['meet_up', 'mindset', 'move'])
  })
})

describe('the note', () => {
  it('Move in 5 minutes: planned, with nothing in it, the note, and an open ring, the same after a reload', async () => {
    const store = setup()
    const p = await plan(store, { focus: ['move'], minutes: 5 })
    expect(p).toMatchObject({
      engineVersion: 'bestie-11', suggestions: [], choices: [], ring: { closed: false, grade: null },
      note: 'Move needs at least 10 minutes. Add a little time, or pick something else.',
    })
    expect(await reload(store)).toEqual(p)
  })

  it('names what her time went to, and a skip or a retired card never changes it', async () => {
    const store = setup(only('stretch', 'coffeebreak', 'reachout'))
    const p = await plan(store, { focus: ['move', 'meal', 'meet_up'], minutes: 15 })
    const note = 'Your 15 minutes went to Move and Meet. The rest can wait for a longer day.'
    expect(p.note).toBe(note)
    await skipSuggestion(store, MEMBER, p.suggestions[0].id, NOW)
    expect((await reload(store)).note).toBe(note)
    retire(store, p.suggestions[1].slug)
    expect(await reload(store)).toMatchObject({ suggestions: [], note })
  })

  it('a card that covers two Pillars still counts for both once it is retired', async () => {
    const store = setup(only('colleaguelunch'))
    const p = await plan(store, { focus: ['meal', 'meet_up'] })
    expect([slugs(p.suggestions), p.note]).toEqual([['colleaguelunch'], null])
    retire(store, 'colleaguelunch')
    expect(await reload(store)).toMatchObject({ suggestions: [], note: null })
  })

  it('the first breath fills no Pillar and never closes the ring alone', async () => {
    const store = setup(only('firstbreath'))
    const p = await plan(store, { focus: ['mindset'] })
    expect(p.note).toBe('Nothing new for Me Time fits right now. Add a little time, or pick something else.')
    await firstBreathStart(store, MEMBER, NOW)
    const r = await firstBreathDone(store, MEMBER, day(0, 2), () => 0.99)
    if (r.outcome !== 'planned') throw new Error(r.outcome)
    expect(slugs(r.plan.suggestions)).toEqual(['firstbreath'])
    expect(r.plan).toMatchObject({ note: p.note, ring: { closed: false, grade: null } })
    expect(r.game.ring).toEqual({ closed: false, grade: null })
    expect(await store.closedDays('m1')).toEqual([])
  })

  it('nor when she skips the rest; with something done it closes as usual', async () => {
    const store = setup()
    const p = await plan(store, { focus: ['meal'] })
    await firstBreathStart(store, MEMBER, NOW)
    await firstBreathDone(store, MEMBER, day(0, 2), () => 0.99)
    expect((await reload(store)).choices).toHaveLength(2)
    await skipSuggestion(store, MEMBER, p.suggestions[0].id, day(0, 3))
    expect((await reload(store)).ring.closed).toBe(false)

    const other = setup()
    const q = await plan(other, { focus: ['meal'] })
    await firstBreathStart(other, MEMBER, NOW)
    await firstBreathDone(other, MEMBER, day(0, 2), () => 0.99)
    expect((await tick(other, q.suggestions[0].id, day(0, 90))).plan.ring.closed).toBe(true)
  })
})

describe('the why line', () => {
  /** Every plan has the light versions behind it; a fuller item leads. */
  const withLight = (catalogue: CatalogueItem[]) => [...catalogue, ...only('stretch', 'smoothiehome', 'journal', 'reachout')]
  const whyOf = async (catalogue: CatalogueItem[], input: Record<string, unknown>) => (await plan(setup(withLight(catalogue)), input)).suggestions[0].why
  // Shown long ago, so "New for you." stays out of the way.
  const seen = async (items: CatalogueItem[], input: Record<string, unknown>, offers: PlaceOffer[] = []) => {
    const catalogue = withLight(items)
    const store = setup(catalogue, offers)
    for (const i of catalogue) await past(store, -40, i.slug, 'shown')
    return (await plan(store, input)).suggestions[0].why
  }

  it('says what she asked for and that it fits her time', async () => {
    const glow = only('glowbowl')
    for (const [minutes, words] of [[45, 'your 45 minutes'], [60, 'your hour'], [90, 'your 1 hour 30 minutes'], [120, 'your 2 hours'], [240, 'your day'], [300, 'your day']] as const)
      expect(await seen(glow, { focus: ['meal'], minutes, budgetAed: 0 })).toBe(`You asked for Meal, and this fits ${words}.`)
    expect(await whyOf(glow, { focus: ['meal'], budgetAed: 0 })).toBe('New for you. You asked for Meal, and this fits your hour.')
  })

  it('names both when an item covers two she picked, only what she picked, and the new names', async () => {
    const [dinner] = only('lovedonesdinner')
    expect(why(dinner, { energy: 'steady', minutes: 60, budgetAed: 0, goal: null, focus: ['meet_up', 'meal'], area: 'Deira' }, date(0), false)).toBe('You asked for Meal and Meet, and this fits your hour.')
    expect(await seen([dinner], { focus: ['meet_up'] })).toBe('You asked for Meet, and this fits your hour.')
    expect(await seen(only('bodyscan'), { focus: ['mindset'] })).toBe('You asked for Me Time, and this fits your hour.')
  })

  it('keeps the low-energy line before it', async () => {
    expect(await seen(only('bodyscan'), { focus: ['mindset'], energy: 'low' })).toMatch(/^(You said low energy|Nothing too demanding|Easy on a low).*\. You asked for Me Time, and this fits your hour\.$/)
  })

  it('with a budget, says when no place nearby fits and this one is for home', async () => {
    const LINE = 'Nothing nearby fits your time and budget, so here is one for home. '
    const items = only('glowbowl', 'bowl')
    const near = [offer('b', 'bowl', 0.004, 90)]
    expect(await seen(items, { focus: ['meal'], minutes: 30 }, near)).toBe(`${LINE}You asked for Meal, and this fits your 30 minutes.`)
    expect(await seen(items, { focus: ['meal'], minutes: 30, budgetAed: 0 }, near)).not.toContain('nearby')
    expect(await seen(only('glowbowl'), { focus: ['meal'], minutes: 30 }, near)).not.toContain('nearby')
    // Near her, and it fits: resting, not missing.
    const store = setup(withLight(items), near)
    await past(store, -1, 'bowl', 'shown')
    const p = await plan(store, { focus: ['meal'], minutes: 90 })
    expect([slugs(p.suggestions), p.suggestions[0].why.includes('nearby')]).toEqual([['glowbowl'], false])
    expect(p.suggestions[0].why).toContain('You asked for Meal')
    // A walk outside is not one for home.
    expect(await seen(only('walk', 'reformer'), { focus: ['move'], minutes: 30 })).not.toContain('for home')
  })

  it('is a quick pick-me-up only when light versions of what she picked need more time than she has', async () => {
    // Light versions: Move 10, Meal 10, Me Time 5, Meet 5.
    const quick = async (focus: Pillar[], minutes: number) => (await plan(setup(), { focus, minutes, budgetAed: 0 })).suggestions.some((s) => s.why.includes('A quick pick-me-up'))
    expect(await quick(['mindset'], 5)).toBe(false)
    expect(await quick(['meal'], 10)).toBe(false)
    expect(await quick(['meal'], 5)).toBe(true)
    expect(await quick(['meal', 'mindset'], 15)).toBe(false)
    expect(await quick(['meal', 'mindset'], 14)).toBe(true)
  })
})

describe('rest and passed-over choices', () => {
  const history = (outcome: Outcome, n: number, choice_rank: number | null): HistoryRow[] =>
    [{ catalogue_item_id: 'x', pillar: 'meal', outcome, plan_date: date(n), choice_rank }]

  it('a top pick she passed over rests 7 days; other unpicked ones do not', () => {
    expect(restOf(history('not_picked', -7, 1), date(0)).get('x')).toBe(date(-7))
    expect(restOf(history('not_picked', -8, 1), date(0)).size).toBe(0)
    for (const rank of [2, 3, null]) expect(restOf(history('not_picked', -1, rank), date(0)).size).toBe(0)
  })

  it('ranks 2 and 3 come after the rest for 3 days, and an unranked one does not', async () => {
    const lead = async (n: number, rank: number | null) => {
      const store = setup([item('dear', 'meal', { costAed: 50 }), item('plain', 'meal')])
      for (const slug of ['dear', 'plain']) await past(store, -40, slug, 'shown')
      await past(store, n, 'dear', 'not_picked', rank)
      return (await plan(store, { focus: ['meal'] })).suggestions[0].slug
    }
    expect([await lead(-3, 2), await lead(-3, 3), await lead(-4, 2), await lead(-3, null)]).toEqual(['plain', 'plain', 'dear', 'dear'])
  })

  it('a choice she passed over was never shown to her; a swap option she passed on was', async () => {
    const store = setup()
    for (const [slug, outcome, rank] of [['oats', 'not_picked', 1], ['mezze', 'not_picked', 3], ['toast', 'not_picked', null], ['juice', 'shown', 1]] as const)
      await past(store, -2, slug, outcome, rank)
    expect((await store.everShown('m1')).sort()).toEqual(['cat-juice', 'cat-toast'])
  })

  it('over 14 days, a top pick she passed over is not back within 7', async () => {
    const store = setup()
    const passed = new Map<string, number>()
    for (let n = 0; n < 14; n++) {
      const p = await plan(store, { focus: ['mindset'], minutes: 90, budgetAed: 500 }, day(n))
      for (const s of [...p.suggestions, ...p.choices]) expect(n - (passed.get(s.slug) ?? -99), `day ${n}: ${s.slug}`).toBeGreaterThan(7)
      // Every other day she chooses the second instead, as `choose` will record it.
      if (n % 2 === 0) {
        rowOf(store, p.suggestions[0]).outcome = 'not_picked'
        rowOf(store, p.choices[0]).outcome = 'shown'
        passed.set(p.suggestions[0].slug, n)
      }
    }
    expect(passed.size).toBeGreaterThan(3)
  })
})

describe('new for you, inside what she picked', () => {
  const eligible = async (store: Store, ...slugs: string[]) => { for (const s of slugs) await past(store, -40, s, 'shown') }

  it('swaps in something new, never one of the choices', async () => {
    const store = setup([item('a', 'meal', { costAed: 40 }), item('b', 'meal', { costAed: 30 }), item('c', 'meal'), item('d', 'meal', { durationMin: 10 })])
    await eligible(store, 'a', 'c')
    const p = await plan(store, { focus: ['meal'] })
    expect([slugs(p.suggestions), slugs(p.choices), p.suggestions[0].newForYou]).toEqual([['d'], ['b', 'c'], true])

    const nothingElse = setup([item('a', 'meal', { costAed: 40 }), item('b', 'meal', { costAed: 30 }), item('c', 'meal')])
    await eligible(nothingElse, 'a', 'c')
    const q = await plan(nothingElse, { focus: ['meal'] })
    expect([slugs(q.suggestions), slugs(q.choices), q.suggestions[0].newForYou]).toEqual([['a'], ['b', 'c'], false])
  })

  it.each([1, 2, 3])('never swaps in what she passed over as choice %i', async (rank) => {
    const store = setup([item('a', 'meal', { costAed: 40 }), item('b', 'meal', { costAed: 30 }), item('c', 'meal', { costAed: 20 }), item('passed', 'meal')])
    await eligible(store, 'a', 'b', 'c')
    await past(store, -2, 'passed', 'not_picked', rank)
    const p = await plan(store, { focus: ['meal'] })
    // All three others cost something, so the free one may be a choice; it never leads.
    expect([slugs(p.suggestions), p.suggestions[0].newForYou]).toEqual([['a'], false])
  })

  it('keeps the only free one', async () => {
    const free = item('free', 'meal', { intensity: 3 })
    const dear = [item('dear1', 'meal', { costAed: 40, intensity: 2 }), item('dear2', 'meal', { costAed: 30, intensity: 2 })]
    const lead = async (...extra: CatalogueItem[]) => {
      const store = setup([free, ...dear, ...extra])
      await eligible(store, 'free', 'dear1', 'dear2')
      return slugs((await plan(store, { focus: ['meal'], energy: 'high' })).suggestions)[0]
    }
    expect(await lead(item('newdear', 'meal', { costAed: 20 }))).toBe('free')
    expect(await lead(item('newdear', 'meal', { costAed: 20 }), item('newfree', 'meal'))).toBe('newfree')
  })

  it('keeps the only gentle one after two hard Move days, with no Consent asked', async () => {
    const lead = async (hardDays: number[], outcome: Outcome = 'completed') => {
      const store = setup([
        item('gentle', 'move'), item('hard1', 'move', { intensity: 2 }), item('hard2', 'move', { intensity: 2 }), item('newhard', 'move', { intensity: 3 }),
        item('done1', 'move', { intensity: 2 }), item('done2', 'move', { intensity: 3 }),
      ])
      await eligible(store, 'gentle', 'hard1', 'hard2', 'done1', 'done2')
      for (const n of hardDays) await past(store, n, n === -1 ? 'done1' : 'done2', outcome)
      return slugs((await plan(store, { focus: ['move'], energy: 'low' })).suggestions)[0]
    }
    expect(await lead([-2, -1])).toBe('gentle')
    expect(await lead([-1])).toBe('newhard')
    expect(await lead([-3, -2])).toBe('newhard')
    expect(await lead([-2, -1], 'shown')).toBe('newhard')
  })

  it('after two hard Move days at least one of the three is gentle', async () => {
    const offered = async (hardDays: number[]) => {
      const store = setup([
        ...['h1', 'h2', 'h3'].map((s) => item(s, 'move', { intensity: 2 })), item('soft', 'move', { durationMin: 10 }),
        item('done1', 'move', { intensity: 2 }), item('done2', 'move', { intensity: 3 }),
      ])
      for (const n of hardDays) await past(store, n, n === -1 ? 'done1' : 'done2', 'completed')
      const p = await plan(store, { focus: ['move'], energy: 'high' })
      return slugs([...p.suggestions, ...p.choices])
    }
    expect(await offered([-2, -1])).toContain('soft')
    expect(await offered([-1])).not.toContain('soft')
  })

  it('leans only towards a Pillar she picked', () => {
    // A leaning day: Move is her weakest of all, Meal the weaker of the two she picked.
    const n = [0, 1, 2].find((k) => leaningPillar([], date(k)) !== null)!
    const rows: HistoryRow[] = (['meal', 'mindset', 'mindset', 'meet_up'] as Pillar[]).map((pillar) => ({ catalogue_item_id: pillar, pillar, outcome: 'completed', plan_date: date(n - 1), choice_rank: null }))
    expect(leaningPillar(rows, date(n))).toBe('move')
    expect(leaningPillar(rows, date(n), undefined, ['meal', 'mindset'])).toBe('meal')
    expect(leaningPillar(null, date(n), undefined, ['meal'])).toBeNull()
  })
})

describe('which ones ask for a thought', () => {
  const bySlug = (s: string) => fullCatalogue().find((i) => i.slug === s)!

  it('Me Time at home does; a place, the first breath and other Pillars do not', async () => {
    expect(['journal', 'podcast', 'massage', 'spaday', 'firstbreath', 'walk'].map((s) => needsReflection(bySlug(s)))).toEqual([true, true, false, false, false, false])
    const p = await plan(setup(only('journal', 'walk')), { focus: ['move', 'mindset'] })
    expect(p.suggestions.map((s) => [s.slug, s.needsReflection])).toEqual([['walk', false], ['journal', true]])
  })

  it('a massage earns its 10 Me Time points with the tick, once; a thought is not taken', async () => {
    const store = setup(only('massage'))
    const p = await plan(store, { focus: ['mindset'], minutes: 120, budgetAed: 500 })
    const r = await tick(store, p.suggestions[0].id, day(0, 90), { reflection: 'Lovely' })
    expect(store.points.map((x) => [x.pillar, x.amount])).toEqual([['mindset', 10]])
    expect(store.completions[0]).toMatchObject({ proof_kind: 'tick', reflection: null })
    expect(await reflect(store, MEMBER, r.plan.suggestions[0].done!.completionId, 'It stayed with me', day(0, 91))).toEqual({ outcome: 'notFound' })
    expect(store.points).toHaveLength(1)
  })
})

describe('a second Check-in', () => {
  it('after a tick: it still counts, is not offered again, and the old choices are gone', async () => {
    const store = setup()
    const p = await plan(store, { focus: ['mindset'], minutes: 60, budgetAed: 0 })
    await tick(store, p.suggestions[0].id, day(0, 60), { reflection: 'Good' })
    const again = await plan(store, { focus: ['mindset'], minutes: 60, budgetAed: 0 }, day(0, 61))
    const now = slugs([...again.suggestions, ...again.choices])
    expect(now).toHaveLength(3)
    for (const old of slugs([...p.suggestions, ...p.choices])) expect(now).not.toContain(old)
    expect(store.completions.filter((c) => !c.undone_at)).toHaveLength(1)
    expect(store.points.map((x) => x.amount)).toEqual([10])
  })

  it('never offers a second reach-out', async () => {
    const store = setup()
    const p = await plan(setup(only('reachout', 'callfriend', 'photomemory')), { focus: ['meet_up'] })
    expect(p.suggestions).toHaveLength(1)
    await past(store, 0, 'reachout', 'completed')
    for (const [focus, minutes] of [[['meet_up'], 10], [['meet_up'], 60], [['meet_up', 'move'], 30]] as const) {
      const next = await plan(store, { focus, minutes }, day(0, 5))
      const kinds: SuggestionView[] = [...next.suggestions, ...next.choices]
      expect(slugs(kinds).filter((s) => ['reachout', 'callfriend', 'photomemory', 'callfamily'].includes(s))).toEqual([])
    }
  })
})

describe('choosing between them', () => {
  const choose = (store: Store, id: string, now = NOW) => chooseSuggestion(store, MEMBER, id, now)
  async function chosen(store: Store, id: string, now = NOW) {
    const r = await choose(store, id, now)
    if (r.outcome !== 'planned') throw new Error(r.outcome)
    return r.plan
  }
  const outcomes = (store: Store) => store.suggestions.filter((s) => s.choice_rank !== null).map((s) => s.outcome)
  const weightOf = async (store: Store, id: string) =>
    personalWeight(await store.history('m1', date(-30)), store.suggestions.find((s) => s.id === id)!.catalogue_item_id, date(0))
  /** A plan for Meal, with its three. */
  async function three(minutes = 60) {
    const store = setup()
    const p = await plan(store, { focus: ['meal'], minutes })
    const [a, b, c] = [...p.suggestions, ...p.choices]
    return { store, p, a, b, c }
  }

  it('swaps places, back and forth, always with one shown, and nothing counts against any of them', async () => {
    const { store, p, a, b, c } = await three()
    const withB = await chosen(store, b.id, day(0, 1))
    expect([slugs(withB.suggestions), slugs(withB.choices)]).toEqual([[b.slug], [a.slug, c.slug]])
    expect(outcomes(store)).toEqual(['not_picked', 'shown', 'not_picked'])
    expect(await reload(store)).toEqual(withB)
    const withC = await chosen(store, c.id, day(0, 2))
    expect([slugs(withC.suggestions), slugs(withC.choices)]).toEqual([[c.slug], [a.slug, b.slug]])
    expect(outcomes(store)).toEqual(['not_picked', 'not_picked', 'shown'])
    expect(await chosen(store, a.id, day(0, 3))).toEqual(p)
    expect(outcomes(store)).toEqual(['shown', 'not_picked', 'not_picked'])
    expect(await Promise.all([a, b, c].map((s) => weightOf(store, s.id)))).toEqual([0, 0, 0])
  })

  it("each says where Bestie ranked it, so her screen knows whose pick is shown, after a reload too", async () => {
    const ranks = (p: DayPlan) => [p.suggestions, p.choices].map((l) => l.map((s) => s.choiceRank))
    const { store, p, b } = await three()
    expect(ranks(p)).toEqual([[1], [2, 3]])
    await chosen(store, b.id)
    expect(ranks(await reload(store))).toEqual([[2], [1, 3]])
    const several = await plan(setup(), { focus: ['move', 'meal'], minutes: 120 })
    expect(several.suggestions.map((s) => s.choiceRank)).toEqual([null, null])
  })

  it('a real Swap still counts against what she swapped away', async () => {
    const { store, a } = await three()
    const o = await swapOptions(store, MEMBER, a.id, NOW)
    if (o.outcome !== 'options') throw new Error(o.outcome)
    await swapSuggestion(store, MEMBER, a.id, o.options[0].catalogueItemId, NOW)
    expect(await weightOf(store, a.id)).toBe(-2)
  })

  it('choosing the same one twice, or the one already shown, leaves the plan as it is', async () => {
    const { store, p, a, b } = await three()
    expect(await chosen(store, a.id)).toEqual(p)
    const once = await chosen(store, b.id)
    expect(await chosen(store, b.id)).toEqual(once)
    expect(outcomes(store)).toEqual(['not_picked', 'shown', 'not_picked'])
  })

  it('two taps at once on different ones leave exactly one shown', async () => {
    const { store, b, c } = await three()
    await Promise.all([choose(store, b.id), choose(store, c.id)])
    expect(outcomes(store).filter((o) => o === 'shown')).toHaveLength(1)
  })

  it.each(['skip first', 'choose first'])('a skip and a choose at once leave at most one shown: %s', async (order) => {
    const { store, a, b } = await three()
    const skip = () => skipSuggestion(store, MEMBER, a.id, NOW)
    const pick = () => choose(store, b.id)
    await Promise.all(order === 'skip first' ? [skip(), pick()] : [pick(), skip()])
    expect(outcomes(store).filter((o) => o === 'shown').length).toBeLessThanOrEqual(1)
    // Whichever came first, the other found nothing left to do.
    expect([['skipped', 'not_picked', 'not_picked'], ['not_picked', 'shown', 'not_picked']]).toContainEqual(outcomes(store))
  })

  it('a replaced plan, a plan from before midnight, an unknown id and a stranger are refused', async () => {
    const { store, b } = await three()
    expect(await choose(store, 'nope')).toEqual({ outcome: 'notFound' })
    expect(await chooseSuggestion(store, { id: 'm2' }, b.id, NOW)).toEqual({ outcome: 'notJoined' })
    expect(await choose(store, b.id, day(1))).toEqual({ outcome: 'notFound' })
    await plan(store, { focus: ['meal'] }, day(0, 1))
    const before = outcomes(store)
    expect(await choose(store, b.id, day(0, 2))).toEqual({ outcome: 'notFound' })
    expect(outcomes(store)).toEqual(before)
  })

  it('the store refuses a plan replaced after it was read', async () => {
    const { store, p, b } = await three()
    await plan(store, { focus: ['meal'] }, day(0, 1))
    expect(await store.choose('m1', p.id, b.id, NOW.toISOString())).toBeNull()
  })

  it('it is over once she ticks, skips or swaps; undoing the tick opens it again', async () => {
    const ticked = await three()
    await chosen(ticked.store, ticked.b.id)
    const done = await tick(ticked.store, ticked.b.id, day(0, 90))
    expect(await choose(ticked.store, ticked.a.id, day(0, 91))).toEqual({ outcome: 'notOffered' })
    expect(outcomes(ticked.store)).toEqual(['not_picked', 'completed', 'not_picked'])
    await undoCompletion(ticked.store, createMemoryPhotoStore(), MEMBER, done.plan.suggestions[0].done!.completionId, day(0, 92))
    expect(slugs((await chosen(ticked.store, ticked.a.id, day(0, 93))).suggestions)).toEqual([ticked.a.slug])
    expect(outcomes(ticked.store)).toEqual(['shown', 'not_picked', 'not_picked'])

    const skipped = await three()
    await skipSuggestion(skipped.store, MEMBER, skipped.a.id, NOW)
    expect(await choose(skipped.store, skipped.b.id)).toEqual({ outcome: 'notOffered' })

    // An old phone still shows Swap on the ranked card.
    const swapped = await three()
    const o = await swapOptions(swapped.store, MEMBER, swapped.a.id, NOW)
    if (o.outcome !== 'options') throw new Error(o.outcome)
    const s = await swapSuggestion(swapped.store, MEMBER, swapped.a.id, o.options[0].catalogueItemId, NOW)
    if (s.outcome !== 'planned') throw new Error(s.outcome)
    expect(await choose(swapped.store, swapped.b.id)).toEqual({ outcome: 'notOffered' })
    expect([rowOf(swapped.store, s.plan.suggestions[0]).choice_rank, s.plan.choices]).toEqual([null, []])
    expect((await reload(swapped.store)).suggestions).toHaveLength(1)
  })

  it('what she passed over cannot be ticked, skipped or swapped', async () => {
    const { store, a, b } = await three()
    await chosen(store, b.id)
    expect((await complete(store, MEMBER, a.id, {}, day(0, 90))).outcome).toBe('notFound')
    expect((await skipSuggestion(store, MEMBER, a.id, NOW)).outcome).toBe('notFound')
    expect((await swapOptions(store, MEMBER, a.id, NOW)).outcome).toBe('notFound')
  })

  it('chosen 90 minutes after the Check-in, it can be ticked at once', async () => {
    const { store, b } = await three()
    const p = await chosen(store, b.id, day(0, 90))
    expect(p.suggestions[0].readyAt).toBe(b.readyAt)
    expect((await tick(store, b.id, day(0, 90))).plan.suggestions[0].done).not.toBeNull()
  })

  it('when the shown one is retired another can still be chosen; a retired one cannot', async () => {
    const { store, a, b, c } = await three()
    retire(store, a.slug)
    const p = await chosen(store, b.id)
    expect([slugs(p.suggestions), slugs(p.choices)]).toEqual([[b.slug], [c.slug]])
    expect(outcomes(store)).toEqual(['not_picked', 'shown', 'not_picked'])
    expect(await choose(store, a.id)).toEqual({ outcome: 'notOffered' })
    expect(outcomes(store)).toEqual(['not_picked', 'shown', 'not_picked'])
  })

  it('a card that is not one of the three cannot be chosen', async () => {
    const store = setup()
    const p = await plan(store, { focus: ['move', 'meal'], minutes: 120 })
    expect(await choose(store, p.suggestions[0].id)).toEqual({ outcome: 'notOffered' })
  })
})

describe('swapping in a focus plan', () => {
  const optionsFor = async (store: Store, id: string, now = NOW) => {
    const o = await swapOptions(store, MEMBER, id, now)
    if (o.outcome !== 'options') throw new Error(o.outcome)
    return o.options
  }
  const cardOf = (p: DayPlan, pillar: Pillar) => p.suggestions.find((s) => s.pillar === pillar)!
  /** One of each Pillar's own, a spare Meet, and things that cover two. */
  const MIXED = () => [
    item('eat', 'meal', { costAed: 5 }), item('move', 'move', { costAed: 5 }), item('meet', 'meet_up', { costAed: 5 }), item('meet2', 'meet_up'),
    item('eatmeet', 'meal', { pillars: ['meal', 'meet_up'] }), item('movemeet', 'move', { pillars: ['move', 'meet_up'] }),
  ]

  it('with Meal open or done, Meet is never swapped for something that is a Meal too', async () => {
    const store = setup()
    const p = await plan(store, { focus: ['meal', 'meet_up'], minutes: 240, budgetAed: 500 })
    const meet = cardOf(p, 'meet_up')
    expect(meet.pillars).toEqual(['meet_up'])
    const offered = await optionsFor(store, meet.id)
    expect(offered.length).toBeGreaterThan(0)
    for (const o of offered) expect(o.pillars).toEqual(['meet_up'])

    const small = setup(MIXED())
    const q = await plan(small, { focus: ['meal', 'meet_up'], minutes: 120 })
    expect(slugs(q.suggestions)).toEqual(['eat', 'meet'])
    expect(slugs(await optionsFor(small, cardOf(q, 'meet_up').id))).toEqual(['meet2'])
    await tick(small, cardOf(q, 'meal').id, day(0, 60))
    expect(slugs(await optionsFor(small, cardOf(q, 'meet_up').id, day(0, 61)))).toEqual(['meet2'])
  })

  it('a Meal she did still blocks Meal once it is retired; one she had not done does not', async () => {
    const offered = async (done: boolean) => {
      const store = setup(MIXED())
      const p = await plan(store, { focus: ['meal', 'meet_up'], minutes: 120 })
      if (done) await tick(store, cardOf(p, 'meal').id, day(0, 60))
      retire(store, 'eat')
      return slugs(await optionsFor(store, cardOf(p, 'meet_up').id, day(0, 61)))
    }
    expect(await offered(true)).toEqual(['meet2'])
    expect((await offered(false)).sort()).toEqual(['eatmeet', 'meet2'])
  })

  it('with Move skipped, Meet may be swapped for one that covers both, never a Pillar she did not pick, and stays under Meet', async () => {
    const store = setup([...MIXED().filter((i) => i.slug !== 'meet2'), item('movemeal', 'move', { pillars: ['move', 'meal'] })])
    const p = await plan(store, { focus: ['move', 'meet_up'], minutes: 120 })
    expect(slugs(p.suggestions)).toEqual(['move', 'meet'])
    const meet = cardOf(p, 'meet_up')
    expect(await optionsFor(store, meet.id)).toEqual([])
    await skipSuggestion(store, MEMBER, cardOf(p, 'move').id, NOW)
    const options = await optionsFor(store, meet.id)
    expect(slugs(options)).toEqual(['movemeet'])
    const r = await swapSuggestion(store, MEMBER, meet.id, options[0].catalogueItemId, NOW)
    expect(r).toMatchObject({ outcome: 'planned', plan: { suggestions: [{ slug: 'movemeet', pillar: 'meet_up' }] } })
    expect((await swapSuggestion(store, MEMBER, meet.id, 'cat-eatmeet', NOW)).outcome).toBe('notFound')
  })

  it('a card that fills two is swapped only for one that fills both', async () => {
    const both = (slug: string, costAed: number) => item(slug, 'meal', { pillars: ['meal', 'meet_up'], costAed })
    const store = setup([both('dinner', 5), both('tea', 0)])
    const p = await plan(store, { focus: ['meal', 'meet_up'] })
    expect(slugs(p.suggestions)).toEqual(['dinner'])
    const all = [...await store.catalogue('dubai'), item('eat', 'meal'), item('meet', 'meet_up')]
    store.catalogue = async () => all
    expect(slugs(await optionsFor(store, p.suggestions[0].id))).toEqual(['tea'])
  })

  it('Meet alone: one that covers another Pillar too may come in, but is not put first for it', async () => {
    const store = setup([item('meet', 'meet_up', { costAed: 50 }), item('talk', 'meet_up', { costAed: 5 }), item('walktalk', 'move', { pillars: ['move', 'meet_up'] }), item('walk', 'move')])
    const p = await plan(store, { focus: ['meet_up'] })
    expect(slugs(p.suggestions)).toEqual(['meet'])
    store.suggestions.splice(1) // the others were not among her choices
    expect(slugs(await optionsFor(store, p.suggestions[0].id))).toEqual(['talk', 'walktalk'])
  })

  it('offers at most three, with the light version last, and what rests only when nothing else is left', async () => {
    const meals = ['a', 'b', 'c', 'd'].map((s, k) => item(s, 'meal', { costAed: 40 - k }))
    const light = item('light', 'meal', { light: true, fallback: true, durationMin: 5 })
    const store = setup([...meals, light, item('move', 'move')])
    const p = await plan(store, { focus: ['move', 'meal'], minutes: 120 })
    expect(slugs(await optionsFor(store, cardOf(p, 'meal').id))).toEqual(['b', 'c', 'light'])
    await past(store, -3, 'b', 'shown')
    expect(slugs(await optionsFor(store, cardOf(p, 'meal').id))).toEqual(['c', 'd', 'light'])
    for (const s of ['c', 'd', 'light']) await past(store, -2, s, 'shown')
    expect(slugs(await optionsFor(store, cardOf(p, 'meal').id))).toEqual(['b', 'c', 'light'])
  })

  it('the first breath fills nothing: it stops no Me Time swap, and is itself swapped for nothing she did not pick', async () => {
    const store = setup([...only('firstbreath'), item('read', 'mindset', { costAed: 5 }), item('bath', 'mindset'), item('eat', 'meal')])
    const p = await plan(store, { focus: ['mindset', 'meal'], minutes: 120 })
    await firstBreathStart(store, MEMBER, NOW)
    await firstBreathDone(store, MEMBER, day(0, 2), () => 0.99)
    expect(slugs(await optionsFor(store, cardOf(p, 'mindset').id, day(0, 3)))).toEqual(['bath'])

    const other = setup([...only('firstbreath'), item('eat', 'meal'), item('eat2', 'meal')])
    const q = await plan(other, { focus: ['meal', 'move'], minutes: 120 })
    await firstBreathStart(other, MEMBER, NOW)
    const r = await firstBreathDone(other, MEMBER, day(0, 2), () => 0.99)
    if (r.outcome !== 'planned') throw new Error(r.outcome)
    const breath = r.plan.suggestions.find((s) => s.slug === 'firstbreath')!
    await undoCompletion(other, createMemoryPhotoStore(), MEMBER, breath.done!.completionId, day(0, 3))
    await skipSuggestion(other, MEMBER, q.suggestions[0].id, day(0, 4))
    expect(await optionsFor(other, breath.id, day(0, 5))).toEqual([])
  })

  it('without focus the old rule stands: the same Pillars exactly', async () => {
    const store = setup(MIXED())
    const p = await plan(store, { goal: 'connect', minutes: 120 })
    for (const s of p.suggestions) for (const o of await optionsFor(store, s.id)) expect([...o.pillars].sort()).toEqual([...s.pillars].sort())
    const alone = setup([item('meet', 'meet_up', { costAed: 5 }), item('meet2', 'meet_up')])
    const q = await plan(alone, { goal: 'connect', minutes: 120 })
    const all = [...await alone.catalogue('dubai'), ...MIXED().filter((i) => i.pillars.length > 1)]
    alone.catalogue = async () => all
    expect((await optionsFor(alone, q.suggestions[0].id)).map((o) => o.pillars)).toEqual([['meet_up']])
  })
})
