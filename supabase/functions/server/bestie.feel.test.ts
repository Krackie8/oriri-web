/** Feelings (DEC-068): the heart and the three faces reach Bestie, and she learns from them only with a yes. */
import { describe, expect, it } from 'vitest'
import { checkIn, createMemoryBestieStore, feelSuggestion, lovedLift, notForHer, swapOptions, swapSuggestion, todayPlan, type DayPlan, type HistoryRow } from './bestie'

const MEMBER = { id: 'm1' }
const day = (n: number, hour = 5) => new Date(Date.UTC(2026, 10, 16 + n, hour))
const LOW = { energy: 'low', minutes: 60, budgetAed: 0, goal: 'unwind' }
const setup = (consent = true) => createMemoryBestieStore({
  members: [{ id: 'm1', home_area: 'Deira' }, { id: 'm2', home_area: 'Deira' }],
  consents: consent ? [{ memberId: 'm1', purpose: 'personalisation', granted: true, at: '2026-10-01T00:00:00Z' }] : [],
})
type Store = ReturnType<typeof setup>
const plan = async (store: Store, now: Date, input: unknown = LOW): Promise<DayPlan> => {
  const r = await checkIn(store, MEMBER, input, now)
  if (r.outcome !== 'planned') throw new Error(r.outcome)
  return r.plan
}
/** The slugs of 28 mornings after she said `feel` about her first Move, and that Move. */
const month = async (feel: 'loved' | 'skip' | null, consent = true) => {
  const store = setup(consent)
  const first = (await plan(store, day(0))).suggestions[0]
  if (feel) await feelSuggestion(store, MEMBER, first.id, feel, day(0, 6))
  const days: string[][] = []
  for (let n = 1; n <= 28; n++) days.push((await plan(store, day(n))).suggestions.map((s) => s.slug))
  return { slug: first.slug, days, times: days.flat().filter((s) => s === first.slug).length }
}

describe('feelSuggestion', () => {
  it('saves, changes and takes back how it felt, and her plan carries it', async () => {
    const store = setup()
    const s = (await plan(store, day(0))).suggestions[0]
    expect(s.feel).toBeNull()
    for (const f of ['loved', 'skip', null] as const) {
      expect(await feelSuggestion(store, MEMBER, s.id, f, day(0, 6))).toEqual({ outcome: 'saved', learns: true })
      expect((await todayPlan(store, MEMBER, day(0, 7)))!.suggestions[0].feel).toBe(f)
    }
  })
  it('without her Consent it is kept, and says Bestie does not learn from it', async () => {
    const store = setup(false)
    const s = (await plan(store, day(0))).suggestions[0]
    expect(await feelSuggestion(store, MEMBER, s.id, 'loved', day(0, 6))).toEqual({ outcome: 'saved', learns: false })
  })
  it('refuses a feeling it does not know, a stranger, and a Suggestion that is not hers', async () => {
    const store = setup()
    const s = (await plan(store, day(0))).suggestions[0]
    for (const bad of ['great', undefined, 1, {}]) expect((await feelSuggestion(store, MEMBER, s.id, bad, day(0))).outcome).toBe('invalid')
    expect((await feelSuggestion(store, { id: 'nobody' }, s.id, 'loved', day(0))).outcome).toBe('notJoined')
    expect((await feelSuggestion(store, { id: 'm2' }, s.id, 'loved', day(0))).outcome).toBe('notFound')
    expect(store.suggestions.every((x) => !x.feel)).toBe(true)
  })
})

describe('Bestie learns from feelings', () => {
  it('"Not for me" stays out of her plans for 30 days', async () => {
    const control = await month(null)
    expect(control.times).toBeGreaterThan(0) // it does come back when she says nothing
    expect((await month('skip')).times).toBe(0)
  })
  it('what she loved comes back at least as often, and never two days running', async () => {
    const loved = await month('loved')
    expect(loved.times).toBeGreaterThanOrEqual((await month(null)).times)
    loved.days.slice(1).forEach((d, i) => expect(d.includes(loved.slug) && loved.days[i].includes(loved.slug)).toBe(false))
  })
  it('without her Consent, a feeling changes nothing', async () => {
    const quiet = await month(null, false)
    expect((await month('skip', false)).days).toEqual(quiet.days)
    expect((await month('loved', false)).days).toEqual(quiet.days)
  })
  it('a swap never offers what is not for her', async () => {
    const store = setup()
    const p = await plan(store, day(0))
    const s = p.suggestions[0]
    const before = await swapOptions(store, MEMBER, s.id, day(0, 6))
    if (before.outcome !== 'options') throw new Error(before.outcome)
    const swapped = await swapSuggestion(store, MEMBER, s.id, before.options[0].catalogueItemId, day(0, 6))
    if (swapped.outcome !== 'planned') throw new Error(swapped.outcome)
    const now = swapped.plan.suggestions.find((x) => x.slug === before.options[0].slug)!
    await feelSuggestion(store, MEMBER, now.id, 'skip', day(0, 7))
    for (let n = 1; n < 15; n++)
      for (const x of (await plan(store, day(n))).suggestions) {
        const r = await swapOptions(store, MEMBER, x.id, day(n))
        if (r.outcome === 'options') expect(r.options.map((o) => o.slug)).not.toContain(now.slug)
      }
  })
  it('even if nothing is for her, the plan is never empty', async () => {
    const store = setup()
    for (let n = 0; n < 28; n++) {
      const p = await plan(store, day(n), { ...LOW, minutes: 15 })
      expect(p.suggestions.length, `day ${n}`).toBeGreaterThan(0)
      for (const s of p.suggestions) await feelSuggestion(store, MEMBER, s.id, 'skip', day(n, 6))
    }
  })
})

describe('changing her mind the same day', () => {
  it('the later word wins, on whichever Suggestion she said it', async () => {
    const store = setup()
    const s = (await plan(store, day(0))).suggestions[0]
    await feelSuggestion(store, MEMBER, s.id, 'loved', day(0, 8))
    const old = store.suggestions.find((x) => x.id === s.id)!
    store.suggestions.push({ ...old, id: 'other', feel: 'skip', felt_at: day(0, 6).toISOString() })
    const slugs = async () => { const all: string[] = []; for (let n = 8; n < 25; n++) all.push(...(await plan(store, day(n))).suggestions.map((x) => x.slug)); return all }
    expect(await slugs()).toContain(s.slug)
    const again = setup()
    const t = (await plan(again, day(0))).suggestions[0]
    await feelSuggestion(again, MEMBER, t.id, 'loved', day(0, 6))
    again.suggestions.push({ ...again.suggestions.find((x) => x.id === t.id)!, id: 'other', feel: 'skip', felt_at: day(0, 8).toISOString() })
    for (let n = 8; n < 25; n++) expect((await plan(again, day(n))).suggestions.map((x) => x.slug)).not.toContain(t.slug)
  })
})

describe('the rules on their own', () => {
  const row = (id: string, feel: HistoryRow['feel'], plan_date: string): HistoryRow => ({ catalogue_item_id: id, pillar: 'move', outcome: 'shown', plan_date, choice_rank: null, feel })
  it('her latest word wins, whatever order the rows come in', () => {
    const rows = [row('a', 'skip', '2026-11-10'), row('a', 'loved', '2026-11-14'), row('b', 'skip', '2026-11-14'), row('b', 'ok', '2026-11-01'), row('b', null, '2026-11-15')]
    expect([...notForHer(rows)]).toEqual(['b'])
    expect([...notForHer([...rows].reverse())]).toEqual(['b'])
  })
  it('love lifts the item most and its kind a little, capped, fading over 30 days', () => {
    const kind = (id: string) => ({ a: 'gentle', b: 'gentle', c: 'meal' })[id]
    const lift = (id: string, rows: HistoryRow[]) => lovedLift(rows, { id, kind: kind(id)! }, kind, '2026-11-16')
    const today = [row('a', 'loved', '2026-11-16')]
    expect([lift('a', today), lift('b', today), lift('c', today)]).toEqual([2, 0.5, 0])
    expect(lift('a', [row('a', 'loved', '2026-11-01')])).toBeCloseTo(1)
    expect(lift('a', [...today, ...today, row('b', 'loved', '2026-11-16'), row('b', 'loved', '2026-11-16'), row('b', 'loved', '2026-11-16')])).toBe(3)
  })
})
