/** A Check-in with focus (bestie-11): Bestie plans the Pillars she picked, through the module with the in-memory store. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  BESTIE_ENGINE_VERSION, LEGACY_ENGINE_VERSION, checkIn, complete, createMemoryBestieStore, createMemoryPhotoStore, EARNS_NOTHING, feelSuggestion, firstBreathDone, firstBreathStart,
  journal, leaningPillar, needsReflection, reflect, restOf, skipSuggestion, swapOptions, swapSuggestion, todayPlan, undoCompletion, why,
  type CatalogueItem, type DayPlan, type HistoryRow, type Outcome, type PlaceCard, type SuggestionView,
} from './bestie'
import { CATALOGUE_SEED, FIRST_BREATH_ITEM, type Pillar } from './catalogueSeed'
import type { PlaceOffer } from './placesNearby'
import { dubaiDayBounds } from './proof'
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

describe('one Pillar: a pick and up to two others', () => {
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
    const note = 'Move and Meet fill your 15 minutes. Save the rest for a longer day.'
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
    expect(p.note).toBe("Bestie couldn't find a Me Time idea that fits. Try adding time, or pick something else.")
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
    const p = await plan(store, { focus: ['meal', 'move'], minutes: 120 })
    await firstBreathStart(store, MEMBER, NOW)
    await firstBreathDone(store, MEMBER, day(0, 2), () => 0.99)
    for (const s of p.suggestions) await skipSuggestion(store, MEMBER, s.id, day(0, 3))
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

  it('says it fits the time she has, whatever she picked and however long', async () => {
    const glow = only('glowbowl')
    for (const minutes of [45, 60, 240])
      expect(await seen(glow, { focus: ['meal'], minutes, budgetAed: 0 })).toBe('Fits the time you have.')
    expect(await whyOf(glow, { focus: ['meal'], budgetAed: 0 })).toBe('New for you. Fits the time you have.')
    const [dinner] = only('lovedonesdinner')
    expect(why(dinner, { energy: 'steady', minutes: 60, budgetAed: 0, goal: null, focus: ['meet_up', 'meal'], area: 'Deira' }, date(0), false)).toBe('Fits the time you have.')
    expect(await seen(only('bodyscan'), { focus: ['mindset'] })).toBe('Fits the time you have.')
  })

  it('keeps the low-energy line before it', async () => {
    expect(await seen(only('bodyscan'), { focus: ['mindset'], energy: 'low' })).toMatch(/^(You said low energy|Nothing too demanding|Easy on a low).*\. Fits the time you have\.$/)
  })

  it('with a budget, says when no place nearby fits and this one is for home', async () => {
    const LINE = 'Nothing nearby fits your time and budget, so here\'s something for home. '
    const items = only('glowbowl', 'bowl')
    const near = [offer('b', 'bowl', 0.004, 90)]
    expect(await seen(items, { focus: ['meal'], minutes: 30 }, near)).toBe(`${LINE}Fits the time you have.`)
    expect(await seen(items, { focus: ['meal'], minutes: 30, budgetAed: 0 }, near)).not.toContain('nearby')
    expect(await seen(only('glowbowl'), { focus: ['meal'], minutes: 30 }, near)).not.toContain('nearby')
    // Near her, and it fits: resting, not missing.
    const store = setup(withLight(items), near)
    await past(store, -1, 'bowl', 'shown')
    const p = await plan(store, { focus: ['meal'], minutes: 90 })
    expect([slugs(p.suggestions), p.suggestions[0].why.includes('nearby')]).toEqual([['glowbowl'], false])
    expect(p.suggestions[0].why).toContain('Fits the time you have.')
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

  it('what she did not tick never rests; her pick and what she ticked rest 7 days', () => {
    for (const rank of [2, 3, null]) expect(restOf(history('not_picked', -1, rank), date(0)).size).toBe(0)
    for (const [outcome, rank] of [['shown', 1], ['completed', 2], ['completed', 3]] as const) {
      expect(restOf(history(outcome, -7, rank), date(0)).get('x')).toBe(date(-7))
      expect(restOf(history(outcome, -8, rank), date(0)).size).toBe(0)
    }
  })

  it("ranks 2 and 3 come after the rest for a week, like Bestie's pick, and an unranked one does not", async () => {
    const lead = async (n: number, rank: number | null) => {
      const store = setup([item('dear', 'meal', { costAed: 50 }), item('plain', 'meal')])
      for (const slug of ['dear', 'plain']) await past(store, -40, slug, 'shown')
      await past(store, n, 'dear', 'not_picked', rank)
      return (await plan(store, { focus: ['meal'] })).suggestions[0].slug
    }
    expect([await lead(-7, 2), await lead(-7, 3), await lead(-8, 2), await lead(-7, null)]).toEqual(['plain', 'plain', 'dear', 'dear'])
  })

  it('a choice she passed over was never shown to her; a swap option she passed on was', async () => {
    const store = setup()
    for (const [slug, outcome, rank] of [['oats', 'not_picked', 2], ['mezze', 'not_picked', 3], ['toast', 'not_picked', null], ['juice', 'shown', 1]] as const)
      await past(store, -2, slug, outcome, rank)
    expect((await store.everShown('m1')).sort()).toEqual(['cat-juice', 'cat-toast'])
  })

  it('over 14 days, no other recommendation is a repeat, whichever she ticks', async () => {
    const store = setup()
    const shown = new Map<string, number>(), left = new Map<string, number>()
    let others = 0
    for (let n = 0; n < 14; n++) {
      const p = await plan(store, { focus: ['mindset'], minutes: 90, budgetAed: 500 }, day(n))
      for (const s of p.choices) {
        others++
        expect(n - (shown.get(s.slug) ?? -99), `day ${n}: ${s.slug} rests`).toBeGreaterThan(7)
        expect(n - (left.get(s.slug) ?? -99), `day ${n}: ${s.slug} was passed over`).toBeGreaterThan(7)
      }
      const all = [...p.suggestions, ...p.choices]
      const did = all[n % all.length]
      await tick(store, did.id, day(n, 120))
      for (const s of [...p.suggestions, did]) shown.set(s.slug, n)
      for (const s of p.choices) if (s !== did) left.set(s.slug, n)
    }
    expect(others).toBeGreaterThan(5)
  })
})

describe("Bestie's pick for one Pillar", () => {
  it('is the best fresh one, though something she passed over would suit better', async () => {
    const store = setup(only('juice', 'smoothiehome', 'waterfruit'))
    await past(store, -1, 'juice', 'not_picked', 2)
    const p = await plan(store, { focus: ['meal'], minutes: 30, budgetAed: 200 })
    expect([slugs(p.suggestions), slugs(p.choices)]).toEqual([['smoothiehome'], ['waterfruit']])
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

  it.each([2, 3])('never swaps in what she passed over at rank %i, nor lists it', async (rank) => {
    const store = setup([item('a', 'meal', { costAed: 40 }), item('b', 'meal', { costAed: 30 }), item('c', 'meal', { costAed: 20 }), item('passed', 'meal')])
    await eligible(store, 'a', 'b', 'c')
    await past(store, -2, 'passed', 'not_picked', rank)
    const p = await plan(store, { focus: ['meal'] })
    // It is the only free one, and is still left out.
    expect([slugs(p.suggestions), slugs(p.choices), p.suggestions[0].newForYou]).toEqual([['a'], ['b', 'c'], false])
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

describe('which ones may take a thought', () => {
  const bySlug = (s: string) => fullCatalogue().find((i) => i.slug === s)!

  it('Me Time at home does; a place, the first breath and other Pillars do not', async () => {
    expect(['journal', 'podcast', 'massage', 'spaday', 'firstbreath', 'walk'].map((s) => needsReflection(bySlug(s)))).toEqual([true, true, false, false, false, false])
    const p = await plan(setup(only('journal', 'walk')), { focus: ['move', 'mindset'] })
    expect(p.suggestions.map((s) => [s.slug, s.needsReflection])).toEqual([['walk', false], ['journal', true]])
  })

  it('a massage earns its 10 Me Time points with the tick; the old app may still add a thought, which pays nothing more', async () => {
    const store = setup(only('massage'))
    const p = await plan(store, { focus: ['mindset'], minutes: 120, budgetAed: 500 })
    const r = await tick(store, p.suggestions[0].id, day(0, 90))
    expect(store.points.map((x) => [x.pillar, x.amount])).toEqual([['mindset', 10]])
    expect((await reflect(store, MEMBER, r.plan.suggestions[0].done!.completionId, 'It stayed with me', day(0, 91))).outcome).toBe('planned')
    expect(store.completions[0]).toMatchObject({ proof_kind: 'reflection', reflection: 'It stayed with me' })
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

  it('after ticking rank 2: it still counts, nothing of the old plan comes back, and an undo makes it replaced', async () => {
    const store = setup()
    const p = await plan(store, { focus: ['mindset'], budgetAed: 0 })
    const [first, second, third] = [...p.suggestions, ...p.choices]
    const done = (await tick(store, second.id, day(0, 60))).plan.choices[0].done!
    const again = await plan(store, { focus: ['mindset'], budgetAed: 0 }, day(0, 61))
    expect([first, second, third].map((s) => rowOf(store, s).outcome)).toEqual(['replaced', 'completed', 'not_picked'])
    for (const old of slugs([first, second, third])) expect(slugs([...again.suggestions, ...again.choices])).not.toContain(old)
    expect(again.ring).toEqual({ closed: false, grade: 'light' })
    expect((await complete(store, MEMBER, third.id, {}, day(0, 62))).outcome).toBe('notFound')
    const undone = await undoCompletion(store, createMemoryPhotoStore(), MEMBER, done.completionId, day(0, 63))
    expect(undone).toMatchObject({ outcome: 'planned', plan: { id: again.id } })
    expect(rowOf(store, second).outcome).toBe('replaced')
  })

  it('the store refuses an unticked one whose plan was replaced after it was read', async () => {
    const store = setup()
    const p = await plan(store, { focus: ['meal'] })
    await plan(store, { focus: ['meal'] }, day(0, 1))
    const c = { memberId: 'm1', suggestionId: p.choices[0].id, proofKind: 'tick' as const, reflection: null, at: day(0, 90).toISOString(), day: dubaiDayBounds(day(0, 90)) }
    expect(await store.recordCompletion(c, () => EARNS_NOTHING)).toBeNull()
    expect(store.completions).toEqual([])
  })

  it('never offers a second reach-out once the first is retired', async () => {
    const calls = ['a', 'b'].map((s) => item(s, 'meet_up', { kind: 'reach_out' }))
    const store = setup([...calls, item('meet', 'meet_up')])
    await past(store, 0, 'a', 'completed')
    retire(store, 'a')
    const p = await plan(store, { focus: ['meet_up'] }, day(0, 5))
    expect(slugs([...p.suggestions, ...p.choices])).toEqual(['meet'])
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

describe('she may do any or all of them', () => {
  const photos = createMemoryPhotoStore()
  /** Bestie's pick `a`, then `b` and `c`: 20, 20 and 50 minutes, so the grade says what counted. */
  const moves = () => [item('a', 'move', { costAed: 3 }), item('b', 'move', { costAed: 2 }), item('c', 'move', { costAed: 1, durationMin: 50 })]
  async function three(catalogue = moves(), focus: Pillar = 'move') {
    const store = setup(catalogue)
    const p = await plan(store, { focus: [focus] })
    const [a, b, c] = [...p.suggestions, ...p.choices]
    return { store, p, a, b, c }
  }
  const outcomes = (store: Store) => store.suggestions.map((s) => s.outcome)
  const didOf = (p: DayPlan) => slugs([...p.suggestions, ...p.choices].filter((s) => s.done))
  async function undo(store: Store, s: { id: string }, now: Date) {
    const c = store.completions.find((x) => x.suggestion_id === s.id && !x.undone_at)!
    const r = await undoCompletion(store, photos, MEMBER, c.id, now)
    if (r.outcome !== 'planned') throw new Error(r.outcome)
    return r
  }

  it('the second, then the first, then the third: each stays in its place, the first closes the ring and the rest raise the grade', async () => {
    const { store, a, b, c } = await three()
    const steps = [[b, ['b'], 'light'], [a, ['a', 'b'], 'full'], [c, ['a', 'b', 'c'], 'big']] as const
    for (const [k, [s, did, grade]] of steps.entries()) {
      const r = await tick(store, s.id, day(0, 90 + k * 60))
      expect([slugs(r.plan.suggestions), slugs(r.plan.choices), didOf(r.plan)]).toEqual([['a'], ['b', 'c'], did])
      expect(r.game.ring).toEqual({ closed: true, grade })
      expect(await reload(store)).toEqual(r.plan)
    }
    expect(outcomes(store)).toEqual(['completed', 'completed', 'completed'])
    expect(store.points.map((x) => x.amount)).toEqual([10, 10, 10])
  })

  it.each([[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]])('undone in the order %i, %i, %i: back as they were, and only the last undo opens the ring', async (...order) => {
    const { store, p, a, b, c } = await three()
    for (const s of [a, b, c]) await tick(store, s.id, day(0, 90))
    const left = new Set([0, 1, 2])
    for (const k of order) {
      const r = await undo(store, [a, b, c][k], day(0, 91))
      left.delete(k)
      expect(outcomes(store)).toEqual([0, 1, 2].map((i) => (left.has(i) ? 'completed' : i === 0 ? 'shown' : 'not_picked')))
      expect(r.game.ring.closed).toBe(left.size > 0)
      expect(await reload(store)).toEqual(r.plan)
    }
    expect(await reload(store)).toEqual({ ...p, ring: { closed: false, grade: 'big' } })
    // And she can do one again.
    expect((await tick(store, c.id, day(0, 92))).plan.ring.closed).toBe(true)
  })

  it('the first breath closes nothing, and undone it does not keep a done day open', async () => {
    const { store, b } = await three([...moves(), ...only('firstbreath')])
    await firstBreathStart(store, MEMBER, NOW)
    const breath = await firstBreathDone(store, MEMBER, day(0, 2), () => 0.99)
    expect(breath).toMatchObject({ outcome: 'planned', plan: { ring: { closed: false, grade: null } } })
    expect((await tick(store, b.id, day(0, 90))).plan.ring.closed).toBe(true)
    const r = await undo(store, store.suggestions.find((s) => s.catalogue_item_id === 'cat-firstbreath')!, day(0, 91))
    expect(r.plan.ring.closed).toBe(true)
    expect((await undo(store, b, day(0, 92))).plan.ring.closed).toBe(false)
  })

  it('swap and skip are refused for all three, and change nothing', async () => {
    const { store, p, a, b, c } = await three([...moves(), item('d', 'move')])
    for (const s of [a, b, c]) {
      expect(await swapOptions(store, MEMBER, s.id, NOW)).toEqual({ outcome: 'notOffered' })
      expect(await swapSuggestion(store, MEMBER, s.id, 'cat-d', NOW)).toEqual({ outcome: 'notOffered' })
      expect(await skipSuggestion(store, MEMBER, s.id, NOW)).toEqual({ outcome: 'notOffered' })
    }
    expect(await reload(store)).toEqual(p)
  })

  it('each waits for its own minutes since the Check-in, and a retired one cannot be ticked', async () => {
    const { store, b, c } = await three()
    expect(c.readyAt).toBe(day(0, 50).toISOString())
    expect(await complete(store, MEMBER, c.id, {}, day(0, 49))).toEqual({ outcome: 'tooSoon', readyAt: c.readyAt })
    await tick(store, c.id, day(0, 50))
    retire(store, 'b')
    expect((await complete(store, MEMBER, b.id, {}, day(0, 90))).outcome).toBe('notFound')
  })

  it('says where Bestie ranked each; two or more Pillars have no ranks', async () => {
    const { p } = await three()
    expect([p.suggestions, p.choices].map((l) => l.map((s) => s.choiceRank))).toEqual([[1], [2, 3]])
    expect((await plan(setup(), { focus: ['move', 'meal'], minutes: 120 })).suggestions.map((s) => s.choiceRank)).toEqual([null, null])
  })

  it('she can say how any of them felt, ticked or not; a swap option she passed on takes no feeling', async () => {
    const { store, b } = await three()
    expect((await feelSuggestion(store, MEMBER, b.id, 'loved', NOW)).outcome).toBe('saved')
    expect((await reload(store)).choices[0].feel).toBe('loved')
    rowOf(store, b).choice_rank = null
    expect((await feelSuggestion(store, MEMBER, b.id, 'ok', NOW)).outcome).toBe('notFound')
  })

  it('all three at once in the evening are no more suspicious than one of each Pillar', async () => {
    const PER_PILLAR = [item('x', 'move'), item('y', 'meal'), item('z', 'mindset')]
    const flagged = async (catalogue: CatalogueItem[], focus: Pillar[], at: number) => {
      const store = setup(catalogue)
      const p = await plan(store, { focus })
      for (const [k, s] of [...p.suggestions, ...p.choices].entries()) await tick(store, s.id, day(0, at + k))
      expect(store.completions).toHaveLength(3)
      return store.completions.some((c) => c.flagged)
    }
    const same = ['a', 'b', 'c'].map((s) => item(s, 'move'))
    // 60 minutes back to back: at 20:00, once they could all be done, and too soon.
    for (const [at, expected] of [[11 * 60, false], [75, false], [30, true]] as const)
      expect([await flagged(same, ['move'], at), await flagged(PER_PILLAR, ['move', 'meal', 'mindset'], at)]).toEqual([expected, expected])
  })

  it('a retired one still counts its minutes when a burst is judged', async () => {
    const { store, a, b, c } = await three(['a', 'b', 'c'].map((s) => item(s, 'move')))
    await tick(store, a.id, day(0, 60))
    retire(store, 'a')
    await tick(store, b.id, day(0, 61))
    await tick(store, c.id, day(0, 62)) // 60 minutes of activity, and 15 of margin
    expect(store.completions.map((x) => x.flagged)).toEqual([true, true, true])
  })

  describe('several Meals or reach-outs', () => {
    const meals = () => ['a', 'b', 'c'].map((s, k) => item(s, 'meal', { costAed: 3 - k }))
    const earned = (store: Store, s: { id: string }) => {
      const ids = store.completions.filter((c) => c.suggestion_id === s.id).map((c) => c.id)
      return store.points.filter((x) => ids.includes(x.completion_id!)).map((x) => x.amount)
    }

    it('two at lunch earn once, drop once, and are both in her Journal; dinner earns again', async () => {
      const { store, a, b, c } = await three(meals(), 'meal')
      const always = (id: string, now: Date) => complete(store, MEMBER, id, {}, now, () => 0)
      expect(await always(b.id, day(0, 180))).toMatchObject({ outcome: 'planned', game: { newBadges: [{ key: 'nourished' }] } })
      // Her 40 minutes are a Full day; it dropped nothing.
      expect(await always(a.id, day(0, 181))).toMatchObject({ outcome: 'planned', game: { newBadges: [{ key: 'full_1' }] } })
      expect([earned(store, b), earned(store, a)]).toEqual([[10], []])
      expect((await journal(store, photos, MEMBER, day(0, 182))).entries.map((e) => e.title)).toEqual(['a', 'b'])
      await tick(store, c.id, day(0, 9 * 60))
      expect(earned(store, c)).toEqual([10])
    })

    it('two ticked at the same moment earn once', async () => {
      const { store, a, b } = await three(meals(), 'meal')
      const r = await Promise.all([a, b].map((s) => complete(store, MEMBER, s.id, {}, day(0, 180), () => 0.99)))
      expect(r.map((x) => x.outcome)).toEqual(['planned', 'planned'])
      expect(store.points).toHaveLength(1)
    })

    it('undoing the one that earned leaves the other saved, without its points; ticked again it earns again', async () => {
      const { store, a, b } = await three(meals(), 'meal')
      await tick(store, a.id, day(0, 180))
      await tick(store, b.id, day(0, 181))
      const r = await undo(store, a, day(0, 182))
      expect([didOf(r.plan), r.plan.ring.closed]).toEqual([['b'], true])
      expect([earned(store, a), earned(store, b)]).toEqual([[10, -10], []])
      await tick(store, a.id, day(0, 183))
      expect([earned(store, a), earned(store, b)]).toEqual([[10, -10, 10], []])
    })

    it('one reach-out a day earns, and the others are saved', async () => {
      const calls = ['a', 'b', 'c'].map((s, k) => item(s, 'meet_up', { kind: 'reach_out', costAed: 3 - k }))
      const { store, a, b, c } = await three(calls, 'meet_up')
      for (const [k, s] of [c, a, b].entries()) await tick(store, s.id, day(0, 60 + k * 300))
      expect([a, b, c].map((s) => earned(store, s))).toEqual([[], [], [5]])
      expect(store.completions.map((x) => x.proof_kind)).toEqual(['reach_out', 'reach_out', 'reach_out'])
    })

    it('a Meal or reach-out that earned still counts once its item is retired', async () => {
      const lunch = await three(meals(), 'meal')
      await tick(lunch.store, lunch.a.id, day(0, 180))
      retire(lunch.store, 'a')
      await tick(lunch.store, lunch.b.id, day(0, 181))
      expect([earned(lunch.store, lunch.a), earned(lunch.store, lunch.b)]).toEqual([[10], []])

      const calls = await three(['a', 'b', 'c'].map((s, k) => item(s, 'meet_up', { kind: 'reach_out', costAed: 3 - k })), 'meet_up')
      await tick(calls.store, calls.a.id, day(0, 60))
      retire(calls.store, 'a')
      await tick(calls.store, calls.b.id, day(0, 600))
      expect([earned(calls.store, calls.a), earned(calls.store, calls.b)]).toEqual([[5], []])
    })

    it.each([[false, false], [true, false], [false, true]])('a thought never pays for a second Meal that is Me Time too (the first undone: %s, retired: %s)', async (undone, retired) => {
      const store = setup([item('a', 'meal', { costAed: 3 }), item('b', 'meal', { pillars: ['meal', 'mindset'] })])
      const p = await plan(store, { focus: ['meal'] })
      const stored = await store.appendSuggestion('m1', p.id, { catalogue_item_id: 'cat-b', pillar: 'meal', is_light: false, is_new_for_you: false, reason: 'r', engine_version: 'x' }, NOW.toISOString())
      await tick(store, p.suggestions[0].id, day(0, 180))
      await tick(store, stored!.id, day(0, 181))
      if (undone) await undo(store, p.suggestions[0], day(0, 182))
      if (retired) retire(store, 'a')
      const second = store.completions[1]
      expect((await reflect(store, MEMBER, second.id, 'So good', day(0, 183))).outcome).toBe('planned')
      expect(second.reflection).toBe('So good')
      expect(earned(store, stored!)).toEqual([])
    })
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

describe('the sunset with a friend, the mall walk and map searches (12-25)', () => {
  const only = (...slugs: string[]) => fullCatalogue().filter((i) => slugs.includes(i.slug))
  const at = (utc: string) => new Date(utc)
  const planFor = async (slugs: string[], now: Date, body: Record<string, unknown> = {}) => {
    const store = createMemoryBestieStore({ catalogue: only(...slugs), members: [{ id: 'm', home_area: 'Mirdif' }] })
    const r = await checkIn(store, { id: 'm' }, { energy: 'low', minutes: 60, budgetAed: 0, focus: ['meet_up'], ...body }, now)
    if (r.outcome !== 'planned') throw new Error(r.outcome)
    return r.plan
  }
  // Sunset in Dubai on 25 December is about 5:36pm, 13:36 UTC.
  it('is offered until half an hour before the sunset, and not after', async () => {
    expect((await planFor(['sunsetfriend'], at('2026-12-25T12:55:00Z'))).suggestions.map((s) => s.slug)).toEqual(['sunsetfriend'])
    for (const late of ['2026-12-25T13:15:00Z', '2026-12-25T17:00:00Z']) expect((await planFor(['sunsetfriend'], at(late))).suggestions).toEqual([])
  })
  it('names the sunset in summer too, and never says to go after it', async () => {
    const [s] = (await planFor(['sunsetfriend'], at('2027-07-10T05:00:00Z'))).suggestions
    expect(s.why).toMatch(/Sunset is around 7:\d\dpm\./)
    expect(s.why).not.toContain('Go after')
  })
  it('searches the map for something a map knows', async () => {
    const [s] = (await planFor(['sunsetfriend'], at('2026-12-25T05:00:00Z'))).suggestions
    expect(decodeURIComponent(s.searchUrl ?? '')).toContain('Waterfront promenade near Mirdif')
  })
  it('never calls the mall walk something for home', async () => {
    const [s] = (await planFor(['mallwalk', 'reformer'], at('2026-12-25T05:00:00Z'), { focus: ['move'], energy: 'steady', budgetAed: 100 })).suggestions
    expect(s.slug).toBe('mallwalk')
    expect(s.why).not.toContain('for home')
  })
})
