/** Rest (DEC-054): what she completed rests 7 days, what she was only shown rests as long (bestie-8), and nothing is forced empty. */
import { describe, expect, it } from 'vitest'
import { checkIn, restOf, seenOf, swapOptions, createMemoryBestieStore, type DayPlan } from './bestie'
import { seed10Catalogue } from './testCatalogue'

const MEMBER = { id: 'm1' }
const day = (n: number, hour = 5) => new Date(Date.UTC(2026, 10, 16 + n, hour))
const date = (n: number) => day(n).toISOString().slice(0, 10)
const setup = (consent = true) => createMemoryBestieStore({
  members: [{ id: 'm1', home_area: 'Deira' }],
  consents: consent ? [{ memberId: 'm1', purpose: 'personalisation', granted: true, at: '2026-10-01T00:00:00Z' }] : [],
})
type Store = ReturnType<typeof setup>
const plan = async (store: Store, input: unknown, now: Date): Promise<DayPlan> => {
  const r = await checkIn(store, MEMBER, input, now)
  if (r.outcome !== 'planned') throw new Error(r.outcome)
  return r.plan
}
const completeAll = (store: Store, p: DayPlan) => {
  for (const s of p.suggestions) store.suggestions.find((x) => x.id === s.id)!.outcome = 'completed'
}
const row = (outcome: string, plan_date: string, id = 'x') => ({ catalogue_item_id: id, pillar: 'move' as const, outcome: outcome as never, plan_date, choice_rank: null })

describe('restOf', () => {
  const today = '2026-11-16'
  it('a Completion rests 7 days, and is back on the eighth', () => {
    expect(restOf([row('completed', '2026-11-09')], today).has('x')).toBe(true)
    expect(restOf([row('completed', '2026-11-08')], today).has('x')).toBe(false)
  })
  it('something shown, skipped, swapped or replaced rests 7 days too, and is back on the eighth', () => {
    for (const o of ['shown', 'accepted', 'skipped', 'swapped', 'replaced']) {
      expect(restOf([row(o, '2026-11-09')], today).has('x'), o).toBe(true)
      expect(restOf([row(o, '2026-11-08')], today).has('x'), o).toBe(false)
    }
  })
  it('a swap choice she passed on does not rest', () => {
    expect(restOf([row('not_picked', '2026-11-15')], today).size).toBe(0)
  })
  it('what she saw earlier today rests too, so checking in again brings something else', () => {
    expect(restOf([row('completed', today)], today).has('x')).toBe(true)
    expect(restOf([row('shown', today)], today).has('x')).toBe(true)
  })
  it('gives the day she last saw it, the latest of several', () => {
    const r = restOf([row('completed', '2026-11-10'), row('shown', '2026-11-14')], today)
    expect(r.get('x')).toBe('2026-11-14')
  })
})

describe('a Day plan lets things rest', () => {
  const ROOMY = { energy: 'steady', minutes: 120, budgetAed: 250, goal: 'recharge' }

  it('what she completed does not come back for a week while something else fits', async () => {
    const store = setup()
    const first = await plan(store, ROOMY, day(0))
    const move = first.suggestions.find((s) => s.pillars.includes('move'))!
    store.suggestions.find((x) => x.id === move.id)!.outcome = 'completed'
    for (let n = 1; n <= 7; n++) expect((await plan(store, ROOMY, day(n))).suggestions.map((s) => s.slug), `day ${n}`).not.toContain(move.slug)
  })

  it('rests without her personalisation Consent too: it is not learning', async () => {
    const store = setup(false)
    const first = await plan(store, ROOMY, day(0))
    completeAll(store, first)
    const slugs = (await plan(store, ROOMY, day(2))).suggestions.map((s) => s.slug)
    for (const s of first.suggestions) expect(slugs).not.toContain(s.slug)
  })

  it('checking in again the same day never offers what she has already completed', async () => {
    const store = setup()
    const first = await plan(store, ROOMY, day(0))
    completeAll(store, first)
    const again = (await plan(store, ROOMY, day(0, 9))).suggestions.map((s) => s.slug)
    for (const s of first.suggestions) expect(again).not.toContain(s.slug)
  })

  it('is never empty, and never over her time or budget, on short free days she completes every day', async () => {
    for (const energy of ['low', 'steady', 'high'])
      for (const minutes of [5, 15, 30, 60]) {
        const store = setup()
        for (let n = 0; n < 14; n++) {
          const p = await plan(store, { energy, minutes, budgetAed: 0, goal: 'unwind' }, day(n))
          const label = `${energy}/${minutes}/day ${n}`
          expect(p.suggestions.length, label).toBeGreaterThan(0)
          expect(p.suggestions.reduce((t, s) => t + s.minutes, 0), label).toBeLessThanOrEqual(minutes)
          expect(p.suggestions.reduce((t, s) => t + s.costAed, 0), label).toBe(0)
          completeAll(store, p)
        }
      }
  })

  it('when everything that fits is resting, the one she saw longest ago comes first', async () => {
    const store = setup()
    const FIVE = { energy: 'high', minutes: 5, budgetAed: 0 }
    const seen: string[] = []
    for (let n = 0; n < 9; n++) {
      const p = await plan(store, FIVE, day(n))
      const slug = p.suggestions[0].slug
      const lastSeen = seen.lastIndexOf(slug)
      // It may come back inside a week only if every other five-minute pick was seen more recently.
      if (lastSeen >= 0) for (const other of new Set(seen)) expect(seen.lastIndexOf(other), `day ${n}: ${slug} before ${other}`).toBeGreaterThanOrEqual(lastSeen)
      seen.push(slug)
      completeAll(store, p)
    }
    expect(new Set(seen).size).toBeGreaterThanOrEqual(3)
  })

  it('a swap offers rested things before resting ones', async () => {
    const store = setup()
    completeAll(store, await plan(store, ROOMY, day(0)))
    const p = await plan(store, ROOMY, day(2))
    for (const s of p.suggestions) {
      const r = await swapOptions(store, MEMBER, s.id, day(2))
      if (r.outcome !== 'options') throw new Error(r.outcome)
      const resting = restOf(await store.history('m1', date(-28)), date(2))
      const flags = r.options.map((o) => resting.has(o.catalogueItemId))
      if (flags.includes(false)) expect(flags, s.slug).not.toContain(true)
    }
  })
})

describe('variety over weeks (bestie-8)', () => {
  // The Check-ins a real Member made over 16 mornings: she comes every day and ticks almost nothing.
  const MORNINGS = ['low/30/0/unwind', 'low/15/0/unwind', 'high/60/0/connect', 'low/30/100/unwind', 'low/60/500/focus', 'steady/30/0/recharge',
    'steady/60/500/focus', 'high/60/500/unwind', 'low/15/0/glow', 'low/60/0/connect', 'low/15/0/focus', 'low/15/100/unwind', 'low/30/0/recharge',
    'low/60/100/recharge', 'low/120/1000/glow', 'low/60/0/unwind']
  const replay = async (inputs: string[], days: number, consent = true) => {
    const store = setup(consent)
    const last = new Map<string, number>()
    const seen: string[] = []
    let week = 0, close = 0
    for (let n = 0; n < days; n++) {
      const [energy, minutes, budget, goal] = inputs[n % inputs.length].split('/')
      const p = await plan(store, { energy, minutes: Number(minutes), budgetAed: Number(budget), goal }, day(n))
      expect(p.suggestions.length).toBeGreaterThan(0)
      expect(p.suggestions.reduce((t, s) => t + s.minutes, 0)).toBeLessThanOrEqual(Number(minutes))
      expect(p.suggestions.reduce((t, s) => t + s.costAed, 0)).toBeLessThanOrEqual(Number(budget))
      for (const s of p.suggestions) {
        const gap = n - (last.get(s.slug) ?? -99)
        if (gap <= 7) week++
        if (gap <= 4) close++
        last.set(s.slug, n)
        seen.push(s.slug)
      }
    }
    return { picks: seen.length, distinct: new Set(seen).size, week: week / seen.length, close: close / seen.length }
  }

  it('almost nothing comes back within a week, on real mornings (bestie-7: nearly half)', async () => {
    for (const consent of [true, false]) {
      const r = await replay(MORNINGS, 42, consent)
      expect(r.week, JSON.stringify(r)).toBeLessThan(0.05)
      expect(r.distinct).toBeGreaterThanOrEqual(38)
    }
  })

  it('the same answers every morning still turn the Catalogue over', async () => {
    const r = await replay(['low/60/0/unwind'], 42)
    expect(r.distinct, JSON.stringify(r)).toBeGreaterThanOrEqual(22) // bestie-7: 9
    expect(r.close).toBeLessThan(0.1) // bestie-7: 0.93
  })

  it('checking in again with the same answers brings something else', async () => {
    const store = setup()
    const input = { energy: 'steady', minutes: 60, budgetAed: 100, goal: 'glow' }
    const first = (await plan(store, input, day(0))).suggestions.map((s) => s.slug)
    const again = (await plan(store, input, day(0, 9))).suggestions.map((s) => s.slug)
    expect(again.filter((s) => first.includes(s)).length).toBeLessThan(first.length)
    expect(again[0]).not.toBe(first[0])
  })

  it('a quick item stands in for a repeat on a full day, but never in a first plan', async () => {
    const QUICK = ['quickwalk', 'coffeebreak', 'waterfruit', 'teafortwoclip', 'daylight', 'callfriend']
    // The bestie-10 seed: a bigger Catalogue has enough free items not to repeat within these ten days.
    const store = createMemoryBestieStore({ catalogue: seed10Catalogue(), members: [{ id: 'm1', home_area: 'Deira' }],
      consents: [{ memberId: 'm1', purpose: 'personalisation', granted: true, at: '2026-10-01T00:00:00Z' }] })
    const slugs: string[][] = []
    for (let n = 0; n < 10; n++) slugs.push((await plan(store, { energy: 'low', minutes: 60, budgetAed: 0, goal: 'unwind' }, day(n))).suggestions.map((s) => s.slug))
    expect(slugs[0].filter((s) => QUICK.includes(s))).toEqual([])
    expect(slugs.flat().some((s) => QUICK.includes(s))).toBe(true)
  })
})

describe('one reach-out a day', () => {
  it('after she has done one, checking in again offers no other', async () => {
    const store = setup()
    const input = { energy: 'low', minutes: 60, budgetAed: 0, goal: 'connect' }
    const REACH = ['reachout', 'callfriend', 'photomemory']
    const first = await plan(store, input, day(0))
    store.suggestions.find((x) => x.id === first.suggestions[0].id)!.catalogue_item_id = 'cat-callfriend'
    store.suggestions.find((x) => x.id === first.suggestions[0].id)!.outcome = 'completed'
    for (const minutes of [10, 15, 60, 120]) {
      const again = await plan(store, { ...input, minutes }, day(0, 9))
      expect(again.suggestions.filter((s) => REACH.includes(s.slug)).map((s) => s.slug), String(minutes)).toEqual([])
    }
  })
})

describe('seenOf', () => {
  it('counts days, not rows; fades over 30 days; leaves out what she only passed on in a swap', () => {
    const rows = [row('replaced', '2026-11-16'), row('shown', '2026-11-16'), row('shown', '2026-11-01'), row('not_picked', '2026-11-15', 'y')]
    const s = seenOf(rows, '2026-11-16')
    expect(s.get('x')).toBeCloseTo(1.5)
    expect(s.has('y')).toBe(false)
  })
})
