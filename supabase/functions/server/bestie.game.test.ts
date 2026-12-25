/**
 * Bestie game, step 1, task 3: settleGame after every Completion, undo and skip, and the ring in every plan
 * reply. Through the module with the in-memory store (seed Catalogue).
 */
import { describe, expect, it, vi } from 'vitest'
import { checkIn, complete, createMemoryBestieStore, EARNS_NOTHING, skipSuggestion, todayPlan, undoCompletion, createMemoryPhotoStore, type DayPlan, type SuggestionView } from './bestie'
import { smallCatalogue } from './testCatalogue'
import { GAME_LAUNCH, SURPRISE_POOL } from './game'
import { dubaiDayBounds } from './proof'

const MEMBER = { id: 'm1' }
const dubai = (hhmm: string, date = '2026-12-22') => new Date(`${date}T${hhmm}:00+04:00`)
const plus = (d: Date, minutes: number) => new Date(d.getTime() + minutes * 60_000)
// From the seed: walk 20 + glowbowl 15 + sleep 5 (a Mindset) = 40 minutes, three items.
const FORTY = { energy: 'low', minutes: 40, budgetAed: 0, goal: 'unwind' }
// From the seed: the quick walk alone, 10 minutes.
const TEN = { energy: 'low', minutes: 10, budgetAed: 0, goal: 'unwind' }
const never = () => 0.99
const always = () => 0
const SURPRISES = SURPRISE_POOL.map((p) => p.key)

const setup = () => ({ store: createMemoryBestieStore({ catalogue: smallCatalogue(), members: [{ id: 'm1', home_area: 'Dubai Marina' }] }), photos: createMemoryPhotoStore() })
type Store = ReturnType<typeof setup>['store']

async function plan(store: Store, input: unknown, now: Date): Promise<DayPlan> {
  const r = await checkIn(store, MEMBER, input, now)
  if (r.outcome !== 'planned') throw new Error(`expected a plan, got ${JSON.stringify(r)}`)
  return r.plan
}
const bySlug = (p: DayPlan, slug: string): SuggestionView => p.suggestions.find((s) => s.slug === slug)!
async function done(store: Store, id: string, now: Date, rand = never, reflection?: string) {
  const r = await complete(store, MEMBER, id, reflection === undefined ? {} : { reflection }, now, rand)
  if (r.outcome !== 'planned') throw new Error(`expected a Completion, got ${JSON.stringify(r)}`)
  return r
}
/** Completes every Suggestion of the plan not done yet, an hour after `t`. Returns the last reply. */
async function closeAll(store: Store, p: DayPlan, t: Date, rand = never) {
  let last: Awaited<ReturnType<typeof done>> | null = null
  for (const s of p.suggestions.filter((x) => !x.done)) last = await done(store, s.id, plus(t, 60), rand, s.pillars.includes('mindset') ? 'It stayed with me.' : undefined)
  return last!
}
const liveKeys = async (store: Store) => (await store.badges('m1')).map((b) => b.key).sort()

describe('settleGame after a Completion', () => {
  it('closing a 3-item 40-minute plan records a full day and awards full_1', async () => {
    const { store } = setup()
    const t = dubai('09:00')
    const p = await plan(store, FORTY, t)
    expect(p.suggestions.map((s) => s.slug)).toEqual(['walk', 'glowbowl', 'sleep'])
    expect(p.ring).toEqual({ closed: false, grade: null })

    const first = await done(store, bySlug(p, 'walk').id, plus(t, 60))
    expect(first.game).toEqual({ ring: { closed: false, grade: null }, newBadges: [] })
    expect(await store.closedDays('m1')).toEqual([])

    const last = await closeAll(store, (await todayPlan(store, MEMBER, t))!, t)
    expect(last.game.ring).toEqual({ closed: true, grade: 'full' })
    expect(last.plan.ring).toEqual({ closed: true, grade: 'full' })
    expect(last.game.newBadges).toEqual([
      { key: 'full_1', name: 'First Full day', line: 'You gave yourself 30 minutes or more.', earnedAt: plus(t, 60).toISOString() },
    ])
    expect(await store.closedDays('m1')).toEqual([{ day: '2026-12-22', grade: 'full' }])
    expect(await liveKeys(store)).toEqual(['full_1'])
  })

  it('a 10-minute plan closes as light and awards nothing', async () => {
    const { store } = setup()
    const t = dubai('09:00')
    const p = await plan(store, TEN, t)
    expect(p.suggestions.map((s) => s.slug)).toEqual(['quickwalk'])
    const r = await done(store, p.suggestions[0].id, plus(t, 60))
    expect(r.game).toEqual({ ring: { closed: true, grade: 'light' }, newBadges: [] })
    expect(await store.closedDays('m1')).toEqual([{ day: '2026-12-22', grade: 'light' }])
    expect(await liveKeys(store)).toEqual([])
  })

  it('recheckin keeps and can raise the day', async () => {
    const { store } = setup()
    const t = dubai('09:00')
    await closeAll(store, await plan(store, TEN, t), t)
    expect(await store.closedDays('m1')).toEqual([{ day: '2026-12-22', grade: 'light' }])

    const t2 = dubai('12:00')
    const again = await plan(store, FORTY, t2)
    expect(again.ring).toEqual({ closed: false, grade: 'light' })
    const r = await done(store, bySlug(again, 'walk').id, plus(t2, 60)) // 10 + 20 = 30 minutes today
    expect(r.game.ring).toEqual({ closed: false, grade: 'full' })
    expect(r.plan.ring).toEqual({ closed: false, grade: 'full' })
    expect(r.game.newBadges.map((b) => b.key)).toEqual(['full_1'])
    expect(await store.closedDays('m1')).toEqual([{ day: '2026-12-22', grade: 'full' }])
  })
})

describe('settleGame after an undo', () => {
  it('undo after close keeps the day', async () => {
    const { store, photos } = setup()
    const t = dubai('09:00')
    const p = await plan(store, FORTY, t)
    await closeAll(store, p, t)
    const before = await store.minutesSince('m1', GAME_LAUNCH)
    const walk = store.completions.find((c) => c.suggestion_id === bySlug(p, 'walk').id && !c.undone_at)!

    const r = await undoCompletion(store, photos, MEMBER, walk.id, plus(t, 70))
    if (r.outcome !== 'planned') throw new Error(r.outcome)
    expect(r.game).toEqual({ ring: { closed: false, grade: 'full' }, newBadges: [] })
    expect(r.plan.ring).toEqual({ closed: false, grade: 'full' })
    expect(await store.closedDays('m1')).toEqual([{ day: '2026-12-22', grade: 'full' }])
    expect(await liveKeys(store)).toEqual(['full_1'])
    expect(await store.minutesSince('m1', GAME_LAUNCH)).toBe(before - 20)
  })
})

describe('settleGame after a skip', () => {
  it('skip can close the ring', async () => {
    const { store } = setup()
    const t = dubai('09:00')
    const p = await plan(store, FORTY, t)
    await done(store, bySlug(p, 'walk').id, plus(t, 60))
    await done(store, bySlug(p, 'glowbowl').id, plus(t, 60))
    const r = await skipSuggestion(store, MEMBER, bySlug(p, 'sleep').id, plus(t, 61))
    if (r.outcome !== 'planned') throw new Error(r.outcome)
    expect(r.game).toEqual({ ring: { closed: true, grade: 'full' }, newBadges: [expect.objectContaining({ key: 'full_1' })] })
    expect(r.plan.ring).toEqual({ closed: true, grade: 'full' })
    expect(await store.closedDays('m1')).toEqual([{ day: '2026-12-22', grade: 'full' }])
  })

  it('skipping all three records nothing', async () => {
    const { store } = setup()
    const t = dubai('09:00')
    const p = await plan(store, FORTY, t)
    let last
    for (const s of p.suggestions) last = await skipSuggestion(store, MEMBER, s.id, t)
    if (last?.outcome !== 'planned') throw new Error(String(last?.outcome))
    expect(last.game).toEqual({ ring: { closed: false, grade: null }, newBadges: [] })
    expect(await store.closedDays('m1')).toEqual([])
  })
})

describe('surprise drops', () => {
  it('drop is rolled once per suggestion', async () => {
    const { store, photos } = setup()
    const t = dubai('09:00')
    const p = await plan(store, FORTY, t)
    const walk = bySlug(p, 'walk')
    const r = await done(store, walk.id, plus(t, 60), always)
    const dropped = r.game.newBadges.map((b) => b.key).filter((k) => SURPRISES.includes(k))
    expect(dropped).toHaveLength(1)
    expect(await liveKeys(store)).toEqual(dropped)

    const c = store.completions.find((x) => x.suggestion_id === walk.id && !x.undone_at)!
    await undoCompletion(store, photos, MEMBER, c.id, plus(t, 61))
    expect(await liveKeys(store)).toEqual([])

    const again = await done(store, walk.id, plus(t, 62), always)
    expect(again.game.newBadges).toEqual([])
    expect(await liveKeys(store)).toEqual([])
  })

  it('a Me Time tick can drop, without a thought', async () => {
    const { store } = setup()
    const t = dubai('06:00') // early bird would be eligible
    const p = await plan(store, FORTY, t)
    const r = await done(store, bySlug(p, 'sleep').id, plus(t, 60), always)
    expect(r.game.newBadges.map((b) => b.key)).toEqual(['early_bird'])
    expect(await liveKeys(store)).toEqual(['early_bird'])
  })
})

describe('the ring in plan replies', () => {
  it('todayPlan carries the stored ring', async () => {
    const { store } = setup()
    const t = dubai('09:00')
    expect(await todayPlan(store, MEMBER, t)).toBeNull()
    await closeAll(store, await plan(store, FORTY, t), t)
    const reloaded = await todayPlan(store, MEMBER, plus(t, 120))
    expect(reloaded!.ring).toEqual({ closed: true, grade: 'full' })
    // The next Dubai day starts with no grade.
    expect(await todayPlan(store, MEMBER, dubai('09:00', '2026-12-23'))).toBeNull()
  })
})

describe('when the game tables fail', () => {
  it('plans and completions still reply, with a plain ring and no badges', async () => {
    const { store } = setup()
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    store.closedDays = async () => { throw new Error('relation does not exist') }
    const t = dubai('09:00')
    const p = await plan(store, TEN, t)
    expect(p.ring).toEqual({ closed: false, grade: null })
    const r = await done(store, p.suggestions[0].id, plus(t, 60))
    expect(r.game).toEqual({ ring: { closed: true, grade: null }, newBadges: [] })
    expect(r.plan.ring).toEqual({ closed: true, grade: null })
    expect(log).toHaveBeenCalledWith(expect.stringContaining('settleGame failed'))
    log.mockRestore()
  })
})

describe('hours milestones', () => {
  /** Twelve hour-long Completions straight through the store, at `when`. */
  async function twelveHours(store: Store, when: Date) {
    const date = new Date(when.getTime() + 4 * 3600_000).toISOString().slice(0, 10)
    const p = await store.recordPlan({
      memberId: 'm1', planDate: date, at: when.toISOString(),
      checkIn: { energy: 'steady', time_min: 720, budget_aed: 0, goal: null, focus: null, city: 'dubai', area: 'Dubai Marina' },
      suggestions: Array.from({ length: 12 }, () => ({
        catalogue_item_id: 'cat-soundbath', pillar: 'move' as const, is_light: false, is_new_for_you: false, reason: 'r', engine_version: 'bestie-7',
      })),
    })
    for (const s of p.suggestions) {
      await store.recordCompletion({ memberId: 'm1', suggestionId: s.id, proofKind: 'tick', reflection: null, at: when.toISOString(), day: dubaiDayBounds(when) }, () => EARNS_NOTHING)
    }
  }

  it('hours count only from GAME_LAUNCH', async () => {
    const { store } = setup()
    await twelveHours(store, new Date(GAME_LAUNCH.getTime() - 3600_000))
    const t = dubai('09:00')
    const r = await done(store, (await plan(store, TEN, t)).suggestions[0].id, plus(t, 60))
    expect(r.game.newBadges.map((b) => b.key)).not.toContain('hours_10')
    expect(await liveKeys(store)).toEqual([])
  })

  it('awards hours_10 from Completions on or after GAME_LAUNCH', async () => {
    const { store } = setup()
    await twelveHours(store, GAME_LAUNCH)
    const t = dubai('09:00')
    const r = await done(store, (await plan(store, TEN, t)).suggestions[0].id, plus(t, 60))
    expect(r.game.newBadges.map((b) => b.key)).toEqual(['hours_10'])
  })
})
