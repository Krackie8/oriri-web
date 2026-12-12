/** Rest (DEC-054): what she completed rests 7 days, what she was only shown rests 3, and nothing is forced empty. */
import { describe, expect, it } from 'vitest'
import { checkIn, restOf, swapOptions, createMemoryBestieStore, type DayPlan } from './bestie'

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
const row = (outcome: string, plan_date: string, id = 'x') => ({ catalogue_item_id: id, pillar: 'move' as const, outcome: outcome as never, plan_date })

describe('restOf', () => {
  const today = '2026-11-16'
  it('a Completion rests 7 days, and is back on the eighth', () => {
    expect(restOf([row('completed', '2026-11-09')], today).has('x')).toBe(true)
    expect(restOf([row('completed', '2026-11-08')], today).has('x')).toBe(false)
  })
  it('something shown, skipped, swapped or replaced rests 3 days, and is back on the fourth', () => {
    for (const o of ['shown', 'accepted', 'skipped', 'swapped', 'replaced']) {
      expect(restOf([row(o, '2026-11-13')], today).has('x'), o).toBe(true)
      expect(restOf([row(o, '2026-11-12')], today).has('x'), o).toBe(false)
    }
  })
  it('a swap choice she passed on does not rest', () => {
    expect(restOf([row('not_picked', '2026-11-15')], today).size).toBe(0)
  })
  it('completed today rests; only shown today does not, so she can check in again', () => {
    expect(restOf([row('completed', today)], today).has('x')).toBe(true)
    expect(restOf([row('shown', today)], today).has('x')).toBe(false)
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
