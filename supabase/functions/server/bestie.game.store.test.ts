/**
 * Bestie game, step 1, task 1: the memory store's daily-game methods, and the migration's tie to the code.
 * The Postgres twins of the same behaviours run in supabase/tests/daily_game_store.test.sql.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { createMemoryBestieStore, EARNS_NOTHING, type NewSuggestion } from './bestie'
import { dubaiDayBounds } from './proof'
import { CATALOGUE_SEED, FIRST_BREATH_ITEM, FIRST_BREATH_SLUG, QUICK_SEED, firstBreathSql } from './catalogueSeed'

const M = 'm1'
const T0 = '2026-12-20T06:00:00.000Z'
const at = (iso: string) => new Date(iso)

const setup = () => {
  const store = createMemoryBestieStore({ members: [{ id: M, home_area: 'Dubai Marina' }, { id: 'm2', home_area: 'Deira' }] })
  return store
}
type Store = ReturnType<typeof setup>

const sug = (slug: string): NewSuggestion => ({
  catalogue_item_id: `cat-${slug}`, pillar: slug === 'firstbreath' ? 'mindset' : slug === 'walk' ? 'move' : slug === 'fridge' ? 'meal' : 'mindset',
  is_light: false, is_new_for_you: false, reason: 'r', engine_version: 'bestie-7',
})

/** A plan for the member with one Suggestion per slug; returns the Suggestion ids by slug. */
async function planWith(store: Store, slugs: string[], planDate = '2026-12-20', memberId = M, when = T0) {
  const p = await store.recordPlan({
    memberId, planDate, at: when,
    checkIn: { energy: 'steady', time_min: 120, budget_aed: 100, goal: null, focus: null, city: 'dubai', area: 'Dubai Marina' },
    suggestions: slugs.map(sug),
  })
  const ids: Record<string, string> = {}
  for (const s of p.suggestions) ids[s.catalogue_item_id.replace('cat-', '')] = s.id
  return { plan: p.plan, ids }
}
const complete = async (store: Store, suggestionId: string, when: string, memberId = M) => {
  const id = await store.recordCompletion({
    memberId, suggestionId, proofKind: 'tick', reflection: null, at: when, day: dubaiDayBounds(at(when)),
  }, () => EARNS_NOTHING)
  if (!id) throw new Error('not completed')
  return id
}

describe('the first-breath Catalogue item', () => {
  it('is a one-minute free light Mindset item for every energy, kept out of both seeds', () => {
    expect(FIRST_BREATH_SLUG).toBe('firstbreath')
    expect(FIRST_BREATH_ITEM).toMatchObject({
      slug: 'firstbreath', pillars: ['mindset'], light: true, fallback: false, durationMin: 1, costAed: 0,
      energyFit: ['low', 'steady', 'high'], goals: ['recharge', 'unwind', 'focus'],
    })
    expect(CATALOGUE_SEED.map((i) => i.slug)).not.toContain('firstbreath')
    expect(QUICK_SEED.map((i) => i.slug)).not.toContain('firstbreath')
  })

  it('the migrations give the live row the seed: the daily game inserts it, the 12-19 rename sets its title', () => {
    const read = (end: string) => {
      const f = readdirSync('supabase/migrations').find((n) => n.endsWith(end))
      if (!f) throw new Error(`no migration ${end}`)
      return readFileSync(`supabase/migrations/${f}`, 'utf8').replace(/\r\n/g, '\n')
    }
    expect(read('_bestie_daily_game.sql')).toContain(firstBreathSql().replace(FIRST_BREATH_ITEM.title, 'One minute to breathe'))
    expect(read('_first_breath_title.sql')).toContain(
      `update bestie.catalogue_items set title = '${FIRST_BREATH_ITEM.title}' where slug = 'firstbreath';`,
    )
  })

  it('the memory store carries it in its catalogue', async () => {
    const items = await setup().catalogue('dubai')
    expect(items.filter((i) => i.slug === 'firstbreath')).toHaveLength(1)
  })
})

describe('closed days', () => {
  it('stores the grade, never lowers it, and raises it', async () => {
    const s = setup()
    expect(await s.upsertClosedDay(M, '2026-12-20', 'full', at(T0))).toBe('full')
    expect(await s.upsertClosedDay(M, '2026-12-20', 'light', at(T0))).toBe('full')
    expect(await s.upsertClosedDay(M, '2026-12-20', 'big', at(T0))).toBe('big')
    expect(await s.closedDays(M)).toEqual([{ day: '2026-12-20', grade: 'big' }])
  })

  it('keeps one row per Member per day and lists them by day', async () => {
    const s = setup()
    await s.upsertClosedDay(M, '2026-12-21', 'light', at(T0))
    await s.upsertClosedDay(M, '2026-12-20', 'full', at(T0))
    await s.upsertClosedDay('m2', '2026-12-20', 'big', at(T0))
    expect(await s.closedDays(M)).toEqual([{ day: '2026-12-20', grade: 'full' }, { day: '2026-12-21', grade: 'light' }])
  })
})

describe('badges', () => {
  it('member_badges_one_live: a second award of a live key adds nothing', async () => {
    const s = setup()
    expect(await s.awardBadges(M, [{ key: 'full1', completionId: null }], at(T0))).toEqual(['full1'])
    expect(await s.awardBadges(M, [{ key: 'full1', completionId: null }, { key: 'full7', completionId: null }], at(T0))).toEqual(['full7'])
    expect(await s.awardBadges(M, [{ key: 'big1', completionId: null }, { key: 'big1', completionId: null }], at(T0))).toEqual(['big1'])
    expect((await s.badges(M)).map((b) => b.key).sort()).toEqual(['big1', 'full1', 'full7'])
  })

  it('reads earned time and the Completion that dropped it, live only, per Member', async () => {
    const s = setup()
    const { ids } = await planWith(s, ['walk'])
    const c = await complete(s, ids.walk, T0)
    await s.awardBadges(M, [{ key: 'drop1', completionId: c }], at('2026-12-20T07:00:00.000Z'))
    await s.awardBadges('m2', [{ key: 'drop1', completionId: null }], at(T0))
    expect(await s.badges(M)).toEqual([{ key: 'drop1', earnedAt: '2026-12-20T07:00:00.000Z', completionId: c }])
  })

  it('undo frees the drop: the undone Completion takes its badge back and the key can drop again', async () => {
    const s = setup()
    const { ids } = await planWith(s, ['walk', 'fridge'])
    const c = await complete(s, ids.walk, T0)
    const other = await complete(s, ids.fridge, T0)
    await s.awardBadges(M, [{ key: 'drop1', completionId: c }, { key: 'full1', completionId: null }, { key: 'drop2', completionId: other }], at(T0))
    expect(await s.undoCompletion(M, c, '2026-12-20T08:00:00.000Z')).toBe(true)
    expect((await s.badges(M)).map((b) => b.key).sort()).toEqual(['drop2', 'full1'])
    expect(await s.awardBadges(M, [{ key: 'drop1', completionId: other }], at(T0))).toEqual(['drop1'])
  })

  it('a drop for an undone Completion is not awarded', async () => {
    const s = setup()
    const { ids } = await planWith(s, ['walk'])
    const c = await complete(s, ids.walk, T0)
    await s.undoCompletion(M, c, '2026-12-20T08:00:00.000Z')
    expect(await s.awardBadges(M, [{ key: 'drop1', completionId: c }], at(T0))).toEqual([])
    expect(await s.badges(M)).toEqual([])
  })
})

describe('drop rolls', () => {
  it('roll once: the first roll of a Suggestion counts, the second does not, with or without a drop', async () => {
    const s = setup()
    const { ids } = await planWith(s, ['walk', 'fridge'])
    expect(await s.recordRoll(ids.walk, 'drop1', at(T0))).toBe(true)
    expect(await s.recordRoll(ids.walk, null, at(T0))).toBe(false)
    expect(await s.recordRoll(ids.fridge, null, at(T0))).toBe(true)
    expect(await s.recordRoll(ids.fridge, 'drop2', at(T0))).toBe(false)
  })
})

describe('minutes', () => {
  it('sums the duration of live Completions in the window, not undone ones, not the first breath', async () => {
    const s = setup()
    const { ids } = await planWith(s, ['walk', 'fridge', 'firstbreath'])
    const walk = await complete(s, ids.walk, '2026-12-20T06:00:00.000Z') // 20 min
    await complete(s, ids.fridge, '2026-12-20T09:00:00.000Z') // 10 min
    await complete(s, ids.firstbreath, '2026-12-20T09:30:00.000Z') // 1 min, never counts
    const from = at('2026-12-19T20:00:00.000Z')
    const to = at('2026-12-20T20:00:00.000Z')
    expect(await s.todayMinutes(M, from, to)).toBe(30)
    expect(await s.minutesSince(M, from)).toBe(30)
    await s.undoCompletion(M, walk, '2026-12-20T10:00:00.000Z')
    expect(await s.todayMinutes(M, from, to)).toBe(10)
    expect(await s.minutesSince(M, from)).toBe(10)
  })

  it('todayMinutes is [from, to), minutesSince has no end, and another Member never counts', async () => {
    const s = setup()
    const a = await planWith(s, ['walk'], '2026-12-20')
    const b = await planWith(s, ['fridge'], '2026-12-21', M, '2026-12-21T06:00:00.000Z')
    const c = await planWith(s, ['walk'], '2026-12-20', 'm2')
    await complete(s, a.ids.walk, '2026-12-20T06:00:00.000Z')
    await complete(s, b.ids.fridge, '2026-12-20T20:00:00.000Z') // exactly `to`
    await complete(s, c.ids.walk, '2026-12-20T06:00:00.000Z', 'm2')
    const from = at('2026-12-19T20:00:00.000Z')
    const to = at('2026-12-20T20:00:00.000Z')
    expect(await s.todayMinutes(M, from, to)).toBe(20)
    expect(await s.minutesSince(M, from)).toBe(30)
    expect(await s.minutesSince(M, at('2026-12-20T20:00:01.000Z'))).toBe(0)
  })
})

describe('first breath and photo', () => {
  it('marks the first breath offered once, and keeps the first time', async () => {
    const s = setup()
    expect(await s.firstBreathOfferedAt(M)).toBeNull()
    await s.markFirstBreathOffered(M, at(T0))
    await s.markFirstBreathOffered(M, at('2026-12-25T06:00:00.000Z'))
    expect(await s.firstBreathOfferedAt(M)).toBe(T0)
    expect(await s.firstBreathOfferedAt('m2')).toBeNull()
  })

  it('sets and clears the profile photo path', async () => {
    const s = setup()
    expect(await s.profilePhotoPath(M)).toBeNull()
    await s.setProfilePhotoPath(M, 'm1/profile.jpg')
    expect(await s.profilePhotoPath(M)).toBe('m1/profile.jpg')
    await s.setProfilePhotoPath(M, null)
    expect(await s.profilePhotoPath(M)).toBeNull()
  })
})

describe('appendSuggestion', () => {
  it('adds a shown Suggestion to her active plan', async () => {
    const s = setup()
    const { plan } = await planWith(s, ['walk'])
    const r = await s.appendSuggestion(M, plan.id, sug('firstbreath'))
    expect(r).not.toBeNull()
    const stored = await s.activePlan(M, '2026-12-20')
    expect(stored!.suggestions.map((x) => x.catalogue_item_id).sort()).toEqual(['cat-firstbreath', 'cat-walk'])
    expect(stored!.suggestions.find((x) => x.id === r!.id)!.outcome).toBe('shown')
  })

  it('stamps created_at from the caller\'s clock, not the real one (the Proof time gate counts from it)', async () => {
    const s = setup()
    const { plan } = await planWith(s, ['walk'])
    const at = '2026-12-20T05:00:00.000Z'
    const r = await s.appendSuggestion(M, plan.id, sug('firstbreath'), at)
    expect((await s.activePlan(M, '2026-12-20'))!.suggestions.find((x) => x.id === r!.id)!.created_at).toBe(at)
  })

  it('inserts nothing on a replaced plan, or another Member\'s plan', async () => {
    const s = setup()
    const first = await planWith(s, ['walk'])
    await planWith(s, ['fridge']) // replaces the first plan
    const other = await planWith(s, ['walk'], '2026-12-20', 'm2')
    const before = s.suggestions.length
    expect(await s.appendSuggestion(M, first.plan.id, sug('firstbreath'))).toBeNull()
    expect(await s.appendSuggestion(M, other.plan.id, sug('firstbreath'))).toBeNull()
    expect(s.suggestions.length).toBe(before)
  })
})
