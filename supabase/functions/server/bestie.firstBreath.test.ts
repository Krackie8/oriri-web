/**
 * Bestie game, step 1, task 4: the one minute with Bestie, offered once, and kept out of the engine's picks.
 * Through the module with the in-memory store (seed Catalogue plus the first-breath item).
 */
import { describe, expect, it } from 'vitest'
import {
  checkIn, complete, createMemoryBestieStore, firstBreathDone, firstBreathStart, reflect, swapOptions, swapSuggestion, todayPlan, undoCompletion, createMemoryPhotoStore,
  type DayPlan,
} from './bestie'

const MEMBER = { id: 'm1' }
const dubai = (hhmm: string, date = '2026-12-22') => new Date(`${date}T${hhmm}:00+04:00`)
const plus = (d: Date, seconds: number) => new Date(d.getTime() + seconds * 1000)
const GOOD = { energy: 'low', minutes: 120, budgetAed: 250, goal: 'unwind' }
const ENERGIES = ['low', 'steady', 'high']
const TIMES = [5, 10, 15, 20, 30, 45, 60, 90, 120, 240]

const setup = () => createMemoryBestieStore({ members: [{ id: 'm1', home_area: 'Dubai Marina' }] })
type Store = ReturnType<typeof setup>

async function checkedIn(store: Store, input: unknown, now: Date) {
  const r = await checkIn(store, MEMBER, input, now)
  if (r.outcome !== 'planned') throw new Error(`expected a plan, got ${JSON.stringify(r)}`)
  return r
}
const doneOk = async (store: Store, now: Date) => {
  const r = await firstBreathDone(store, MEMBER, now, () => 0)
  if (r.outcome !== 'planned') throw new Error(`expected a Completion, got ${JSON.stringify(r)}`)
  return r
}
const slugs = (p: DayPlan) => p.suggestions.map((s) => s.slug)

describe('the offer', () => {
  it('is made at the first Check-in and stops once she has started or skipped it', async () => {
    const store = setup()
    const t = dubai('09:00')
    expect((await checkedIn(store, GOOD, t)).offerFirstBreath).toBe(true)
    expect((await checkedIn(store, GOOD, plus(t, 30))).offerFirstBreath).toBe(true)
    expect((await firstBreathStart(store, MEMBER, plus(t, 60))).outcome).toBe('started')
    expect((await firstBreathStart(store, MEMBER, plus(t, 70))).outcome).toBe('already')
    expect((await checkedIn(store, GOOD, plus(t, 80))).offerFirstBreath).toBe(false)
  })

  it('is not made to a visitor who already took or skipped it in the browser', async () => {
    const store = setup()
    const r = await checkedIn(store, { ...GOOD, sawFirstBreath: true }, dubai('09:00'))
    expect(r.offerFirstBreath).toBe(false)
    expect(await store.firstBreathOfferedAt('m1')).not.toBeNull()
  })

  it('refuses a stranger', async () => {
    expect((await firstBreathStart(setup(), { id: 'nobody' }, dubai('09:00'))).outcome).toBe('notJoined')
    expect((await firstBreathDone(setup(), { id: 'nobody' }, dubai('09:00'))).outcome).toBe('notJoined')
  })
})

describe('finishing the minute', () => {
  it('needs a start, and 55 seconds', async () => {
    const store = setup()
    const t = dubai('09:00')
    await checkedIn(store, GOOD, t)
    expect((await firstBreathDone(store, MEMBER, plus(t, 120))).outcome).toBe('notStarted')
    await firstBreathStart(store, MEMBER, plus(t, 10))
    const early = await firstBreathDone(store, MEMBER, plus(t, 64))
    expect(early.outcome).toBe('tooSoon')
    expect(await store.badges('m1')).toEqual([])
    expect((await firstBreathDone(store, MEMBER, plus(t, 65), () => 0)).outcome).toBe('planned')
  })

  it('adds a done slice, awards Hello Bestie and changes no points', async () => {
    const store = setup()
    const t = dubai('09:00')
    const before = (await checkedIn(store, GOOD, t)).plan.suggestions.length
    await firstBreathStart(store, MEMBER, plus(t, 10))
    const r = await doneOk(store, plus(t, 70))
    expect(r.plan.suggestions).toHaveLength(before + 1)
    const slice = r.plan.suggestions.find((s) => s.slug === 'firstbreath')!
    expect(slice.done).not.toBeNull()
    expect(slice.why).toBe('One slow minute to start your day.')
    expect(r.game.newBadges.map((b) => b.key)).toEqual(['hello_bestie'])
    expect(r.progress.levelUps).toEqual([])
    expect(store.points).toEqual([])
    expect(r.game.ring.closed).toBe(false)
  })

  it('works once: a second finish finds nothing', async () => {
    const store = setup()
    const t = dubai('09:00')
    await checkedIn(store, GOOD, t)
    await firstBreathStart(store, MEMBER, plus(t, 10))
    await doneOk(store, plus(t, 70))
    expect((await firstBreathDone(store, MEMBER, plus(t, 80))).outcome).toBe('notFound')
  })

  it('works once ever: a second finish on a later day finds nothing', async () => {
    const store = setup()
    const t = dubai('09:00')
    await checkedIn(store, GOOD, t)
    await firstBreathStart(store, MEMBER, plus(t, 10))
    await doneOk(store, plus(t, 70))
    const next = dubai('09:00', '2026-12-23')
    await checkedIn(store, GOOD, next)
    expect((await firstBreathDone(store, MEMBER, plus(next, 70), () => 0)).outcome).toBe('notFound')
    expect(store.completions.filter((c) => !c.undone_at)).toHaveLength(1)
  })

  it('nor after it was undone, on a later day', async () => {
    const store = setup()
    const t = dubai('09:00')
    await checkedIn(store, GOOD, t)
    await firstBreathStart(store, MEMBER, plus(t, 10))
    await doneOk(store, plus(t, 70))
    await undoCompletion(store, createMemoryPhotoStore(), MEMBER, store.completions[0].id, plus(t, 90))
    const next = dubai('09:00', '2026-12-23')
    await checkedIn(store, GOOD, next)
    expect((await firstBreathDone(store, MEMBER, plus(next, 70), () => 0)).outcome).toBe('notFound')
  })

  it('two finishes at once add one slice', async () => {
    const store = setup()
    const t = dubai('09:00')
    await checkedIn(store, GOOD, t)
    await firstBreathStart(store, MEMBER, plus(t, 10))
    const both = await Promise.all([firstBreathDone(store, MEMBER, plus(t, 70), () => 0), firstBreathDone(store, MEMBER, plus(t, 70), () => 0)])
    expect(both.map((r) => r.outcome).sort()).toEqual(['notFound', 'planned'])
    const plan = (await todayPlan(store, MEMBER, plus(t, 80)))!
    expect(plan.suggestions.filter((s) => s.slug === 'firstbreath')).toHaveLength(1)
  })

  it('needs a plan today', async () => {
    const store = setup()
    const t = dubai('09:00')
    await firstBreathStart(store, MEMBER, t)
    expect((await firstBreathDone(store, MEMBER, plus(t, 70))).outcome).toBe('notFound')
  })

  it('cannot be given a Reflection', async () => {
    const store = setup()
    const t = dubai('09:00')
    await checkedIn(store, GOOD, t)
    await firstBreathStart(store, MEMBER, plus(t, 10))
    const r = await doneOk(store, plus(t, 70))
    const id = store.completions.find((c) => !c.undone_at)!.id
    expect((await reflect(store, MEMBER, id, 'Lovely.', plus(t, 80))).outcome).toBe('notFound')
    expect(store.points).toEqual([])
    expect(r.plan.suggestions.find((s) => s.slug === 'firstbreath')!.done!.reflection).toBeNull()
  })

  it('once undone, a hand-made complete with a Reflection earns no points', async () => {
    const store = setup()
    const t = dubai('09:00')
    await checkedIn(store, GOOD, t)
    await firstBreathStart(store, MEMBER, plus(t, 10))
    const r = await doneOk(store, plus(t, 70))
    const slice = r.plan.suggestions.find((s) => s.slug === 'firstbreath')!
    await undoCompletion(store, createMemoryPhotoStore(), MEMBER, store.completions[0].id, plus(t, 90))
    const again = await complete(store, MEMBER, slice.id, { reflection: 'A thought.' }, plus(t, 200), () => 0)
    expect(again.outcome).toBe('planned')
    expect(store.points).toEqual([])
    const live = store.completions.find((c) => !c.undone_at)!
    expect(live.proof_kind).toBe('tick')
    expect(live.reflection).toBeNull()
  })

  it('can be undone, and Hello Bestie stays', async () => {
    const store = setup()
    const t = dubai('09:00')
    await checkedIn(store, GOOD, t)
    await firstBreathStart(store, MEMBER, plus(t, 10))
    await doneOk(store, plus(t, 70))
    const id = store.completions.find((c) => !c.undone_at)!.id
    const u = await undoCompletion(store, createMemoryPhotoStore(), MEMBER, id, plus(t, 90))
    expect(u.outcome).toBe('planned')
    expect((await store.badges('m1')).map((b) => b.key)).toEqual(['hello_bestie'])
  })

  it('the first breath alone grades nothing', async () => {
    const store = setup()
    const t = dubai('09:00')
    await checkedIn(store, GOOD, t)
    await firstBreathStart(store, MEMBER, plus(t, 10))
    const r = await doneOk(store, plus(t, 70))
    expect(r.game.ring.grade).toBeNull()
  })
})

describe('keeping it out of the engine', () => {
  it('firstbreath survives a swap', async () => {
    const store = setup()
    const t = dubai('09:00')
    const p = (await checkedIn(store, GOOD, t)).plan
    await firstBreathStart(store, MEMBER, plus(t, 10))
    await doneOk(store, plus(t, 70))
    const target = p.suggestions[0]
    const opts = await swapOptions(store, MEMBER, target.id, plus(t, 80))
    if (opts.outcome !== 'options') throw new Error(opts.outcome)
    const s = await swapSuggestion(store, MEMBER, target.id, opts.options[0].catalogueItemId, plus(t, 90))
    if (s.outcome !== 'planned') throw new Error(s.outcome)
    const slice = s.plan.suggestions.find((x) => x.slug === 'firstbreath')
    expect(slice?.done).not.toBeNull()
  })

  it('swap options never offer it', async () => {
    for (const energy of ENERGIES) for (const minutes of [10, 30, 60, 120]) {
      const store = setup()
      const t = dubai('09:00')
      const p = (await checkedIn(store, { energy, minutes, budgetAed: 250, goal: 'unwind' }, t)).plan
      for (const s of p.suggestions) {
        const o = await swapOptions(store, MEMBER, s.id, t)
        if (o.outcome !== 'options') throw new Error(o.outcome)
        expect(o.options.map((x) => x.slug)).not.toContain('firstbreath')
      }
    }
  })

  it('no fresh Check-in contains it, whatever the energy, time and goal', async () => {
    let n = 0
    for (const energy of ENERGIES) for (const minutes of TIMES) for (const goal of ['recharge', 'focus', 'glow', 'connect', 'unwind', null]) {
      const store = setup()
      const p = (await checkedIn(store, { energy, minutes, budgetAed: 0, goal }, dubai('09:00'))).plan
      expect(slugs(p)).not.toContain('firstbreath')
      n++
    }
    expect(n).toBeGreaterThanOrEqual(50)
  })

  it('and not with spend, nor on a second day after resting things pile up', async () => {
    const store = setup()
    for (let d = 22; d <= 28; d++) {
      const p = (await checkedIn(store, { energy: 'low', minutes: 5, budgetAed: 0, goal: null }, dubai('09:00', `2026-12-${d}`))).plan
      expect(slugs(p)).not.toContain('firstbreath')
    }
  })
})

describe('the plan engine is unchanged by the first-breath item', () => {
  it('plans the same with and without it in the Catalogue', async () => {
    const a = createMemoryBestieStore({ members: [{ id: 'm1', home_area: 'Dubai Marina' }] })
    const seed = (await a.catalogue('dubai')).filter((i) => i.slug !== 'firstbreath')
    const b = createMemoryBestieStore({ members: [{ id: 'm1', home_area: 'Dubai Marina' }], catalogue: seed })
    for (const input of [GOOD, { energy: 'high', minutes: 30, budgetAed: 0, goal: 'focus' }, { energy: 'steady', minutes: 5, budgetAed: 0, goal: null }]) {
      const pa = (await checkedIn(a, input, dubai('09:00'))).plan
      const pb = (await checkedIn(b, input, dubai('09:00'))).plan
      expect(slugs(pa)).toEqual(slugs(pb))
    }
  })
})

describe('a plain complete() is untouched', () => {
  it('still completes an ordinary Suggestion', async () => {
    const store = setup()
    const t = dubai('09:00')
    const p = (await checkedIn(store, GOOD, t)).plan
    const r = await complete(store, MEMBER, p.suggestions[0].id, {}, plus(t, 3600), () => 0.99)
    expect(r.outcome).toBe('planned')
  })
})
