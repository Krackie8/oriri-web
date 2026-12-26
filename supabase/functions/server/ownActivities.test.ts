import { describe, expect, it } from 'vitest'
import { addOwn, addOwnPhoto, deleteOwnPhoto, ownToday, undoOwn } from './ownActivities'
import {
  BESTIE_ENGINE_VERSION, checkIn, complete, createMemoryBestieStore, createMemoryPhotoStore, journal, profile, swapOptions, todayPlan,
  type Pillar,
} from './bestie'

const ME = { id: 'm1' }, OTHER = { id: 'm2' }
/** A Dubai clock time as a Date. */
const at = (hhmm: string, day = '2026-12-26') => new Date(`${day}T${hhmm}:00+04:00`)
const YES = [{ memberId: 'm1', purpose: 'personalisation', granted: true, at: '2026-12-01T06:00:00Z' }]
const setup = (over: Parameters<typeof createMemoryBestieStore>[0] = {}) =>
  createMemoryBestieStore({ members: [{ id: 'm1', home_area: 'Deira' }, { id: 'm2', home_area: 'Deira' }], ...over })
type Store = ReturnType<typeof setup>
let n = 0
const uuid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`
const plan = async (store: Store, now: Date, over: Record<string, unknown> = {}, user = ME) => {
  const r = await checkIn(store, user, { energy: 'steady', minutes: 60, budgetAed: 200, focus: ['move', 'meal'], ...over }, now)
  if (r.outcome !== 'planned') throw new Error(r.outcome)
  return r.plan
}
const add = async (store: Store, text: string, pillar: Pillar, now: Date, id = uuid()) => {
  const r = await addOwn(store, ME, { id, text, pillar }, now)
  if (r.outcome !== 'saved') throw new Error(r.outcome)
  return r
}
const sums = (store: Store, id = 'm1') => {
  const s = { move: 0, meal: 0, mindset: 0, meet_up: 0 }
  for (const p of store.points) if (p.member_id === id) s[p.pillar] += p.amount
  return s
}
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0, 2, 1, 2, 3])

describe('adding an own activity', () => {
  it('saves her words and one Pillar, and earns 5', async () => {
    const store = setup()
    await plan(store, at('09:00'))
    const r = await add(store, '  Met Sara at JLT for padel ', 'move', at('09:05'))
    expect(r.entry).toMatchObject({ title: 'Met Sara at JLT for padel', pillars: ['move'], own: true, photoUrl: null, completedAt: at('09:05').toISOString() })
    expect(sums(store)).toEqual({ move: 5, meal: 0, mindset: 0, meet_up: 0 })
    expect(store.own[0]).toMatchObject({ activity: 'padel', area: 'Jumeirah Lake Towers (JLT)', with_someone: true, day: '2026-12-26' })
  })
  it('earns once per Pillar per Dubai day; the rest are saved, and she is not told', async () => {
    const store = setup()
    await plan(store, at('09:00'))
    const first = await add(store, 'yoga', 'move', at('09:05'))
    const second = await add(store, 'a run', 'move', at('10:00'))
    await add(store, 'read my book', 'mindset', at('11:00'))
    expect(sums(store)).toEqual({ move: 5, meal: 0, mindset: 5, meet_up: 0 })
    expect(Object.keys(second.entry)).toEqual(Object.keys(first.entry))
    await plan(store, at('00:05', '2026-12-27'))
    await add(store, 'yoga', 'move', at('00:06', '2026-12-27'))
    expect(sums(store).move).toBe(10)
  })
  it('an own Meal earns nothing at a mealtime a Bestie Meal already earned, and never blocks one', async () => {
    const store = setup()
    const p = await plan(store, at('12:00'), { focus: ['meal'] })
    await complete(store, ME, p.suggestions[0].id, {}, at('12:30'))
    const paid = sums(store).meal
    await add(store, 'lunch with mum', 'meal', at('13:00'))
    expect(sums(store).meal).toBe(paid)
    const other = setup()
    const q = await plan(other, at('12:00'), { focus: ['meal'] })
    await add(other, 'lunch', 'meal', at('12:10'))
    await complete(other, ME, q.suggestions[0].id, {}, at('12:30'))
    expect(sums(other).meal).toBe(paid + 5)
  })
  it('sent twice, it is saved and paid once', async () => {
    const store = setup()
    await plan(store, at('09:00'))
    const id = uuid()
    const a = await add(store, 'yoga', 'move', at('09:05'), id)
    const b = await add(store, 'yoga', 'move', at('09:06'), id)
    expect(b.entry).toEqual(a.entry)
    expect(store.own).toHaveLength(1)
    expect(sums(store).move).toBe(5)
  })
  it('refuses what it cannot use, and writes nothing', async () => {
    const store = setup()
    await plan(store, at('09:00'))
    const id = uuid()
    for (const raw of [{ id, text: '   ', pillar: 'move' }, { id, text: 'x'.repeat(81), pillar: 'move' }, { id, text: 'yoga', pillar: 'sleep' },
      { id, text: 5, pillar: 'move' }, { id: 'nope', text: 'yoga', pillar: 'move' }, null, 'yoga'])
      expect((await addOwn(store, ME, raw, at('09:05'))).outcome).toBe('invalid')
    expect((await addOwn(store, { id: 'stranger' }, { id, text: 'yoga', pillar: 'move' }, at('09:05'))).outcome).toBe('notJoined')
    expect((await addOwn(store, OTHER, { id, text: 'yoga', pillar: 'move' }, at('09:05'))).outcome).toBe('noCheckIn')
    expect(store.own).toEqual([])
    expect((await add(store, '🎾'.repeat(80), 'move', at('09:05'))).entry.title).toHaveLength(160) // 80 characters as she sees them
  })
  it("another Member's id is never reused or shown", async () => {
    const store = setup()
    await plan(store, at('09:00'))
    await plan(store, at('09:00'), {}, OTHER)
    const id = uuid()
    await add(store, 'yoga', 'move', at('09:05'), id)
    expect((await addOwn(store, OTHER, { id, text: 'x', pillar: 'move' }, at('09:06'))).outcome).toBe('invalid')
    expect((await undoOwn(store, createMemoryPhotoStore(), OTHER, id, at('09:07'))).outcome).toBe('notFound')
    expect(await ownToday(store, createMemoryPhotoStore(), OTHER, at('09:08'))).toEqual([])
  })
  it('stops at ten a day', async () => {
    const store = setup()
    await plan(store, at('09:00'))
    for (let k = 0; k < 10; k++) await add(store, `thing ${k}`, 'move', at('09:05'))
    expect((await addOwn(store, ME, { id: uuid(), text: 'one more', pillar: 'move' }, at('09:06'))).outcome).toBe('tooMany')
  })
})

describe('undo', () => {
  it('takes the points and the photo back; adding again earns again', async () => {
    const store = setup(), photos = createMemoryPhotoStore()
    await plan(store, at('09:00'))
    const { entry } = await add(store, 'yoga', 'move', at('09:05'))
    expect((await addOwnPhoto(store, photos, ME, entry.completionId, JPEG)).outcome).toBe('saved')
    expect((await undoOwn(store, photos, ME, entry.completionId, at('09:10'))).outcome).toBe('undone')
    expect(sums(store).move).toBe(0)
    expect(photos.files.size).toBe(0)
    expect(await ownToday(store, photos, ME, at('09:11'))).toEqual([])
    expect((await undoOwn(store, photos, ME, entry.completionId, at('09:12'))).outcome).toBe('undone') // sent twice: still true, still once
    expect(sums(store).move).toBe(0)
    expect((await undoOwn(store, photos, ME, entry.completionId, at('09:12', '2026-12-27'))).outcome).toBe('notFound')
    await add(store, 'yoga again', 'move', at('09:15'))
    expect(sums(store).move).toBe(5)
  })
  it('a photo that could not be removed is removed when she tries again', async () => {
    const store = setup(), photos = createMemoryPhotoStore()
    await plan(store, at('09:00'))
    const { entry } = await add(store, 'yoga', 'move', at('09:05'))
    await addOwnPhoto(store, photos, ME, entry.completionId, JPEG)
    const down = { ...photos, remove: async () => { throw new Error('storage is down') } }
    await expect(undoOwn(store, down, ME, entry.completionId, at('09:10'))).rejects.toThrow()
    expect((await undoOwn(store, photos, ME, entry.completionId, at('09:11'))).outcome).toBe('undone')
    expect(photos.files.size).toBe(0)
  })
  it('works only on the same Dubai day', async () => {
    const store = setup(), photos = createMemoryPhotoStore()
    await plan(store, at('23:50'))
    const { entry } = await add(store, 'yoga', 'move', at('23:59'))
    expect((await undoOwn(store, photos, ME, entry.completionId, at('00:01', '2026-12-27'))).outcome).toBe('notFound')
    expect(sums(store).move).toBe(5)
  })
  it('moves her Level up, and a same-day undo takes that back', async () => {
    const store = setup(), photos = createMemoryPhotoStore()
    store.seedPoints('m1', 'move', 25, '2026-12-20T06:00:00.000Z')
    await plan(store, at('09:00'))
    const r = await add(store, 'yoga', 'move', at('09:05'))
    expect(r.progress.levelUps).toEqual([{ pillar: 'move', level: 2 }])
    await undoOwn(store, photos, ME, r.entry.completionId, at('09:10'))
    const p = await profile(store, photos, ME, at('09:11'))
    expect(p.outcome === 'profile' && p.profile.levels.move).toBe(1)
  })
})

describe('photos', () => {
  it('has its own path, only a JPEG, and she can remove it', async () => {
    const store = setup(), photos = createMemoryPhotoStore()
    await plan(store, at('09:00'))
    const { entry } = await add(store, 'yoga', 'move', at('09:05'))
    const id = entry.completionId
    expect((await addOwnPhoto(store, photos, ME, id, new Uint8Array([1, 2, 3, 4]))).outcome).toBe('notJpeg')
    expect((await addOwnPhoto(store, photos, OTHER, id, JPEG)).outcome).toBe('notFound')
    await addOwnPhoto(store, photos, ME, id, JPEG)
    expect([...photos.files.keys()]).toEqual([`m1/own-${id}.jpg`])
    expect((await ownToday(store, photos, ME, at('10:00')))[0].photoUrl).toContain(`own-${id}`)
    expect((await deleteOwnPhoto(store, photos, ME, id)).outcome).toBe('deleted')
    expect(photos.files.size).toBe(0)
  })
})

describe('what it leaves alone', () => {
  it('the plan, ring, hours, badges, Streak and fast-tick flag', async () => {
    const store = setup(), photos = createMemoryPhotoStore()
    await plan(store, at('09:00'))
    const before = await todayPlan(store, ME, at('09:04')), badges = await store.badges('m1')
    for (const p of ['move', 'meal', 'mindset', 'meet_up'] as const) await add(store, `my ${p}`, p, at('09:05'))
    expect(await todayPlan(store, ME, at('09:06'))).toEqual(before)
    expect(await store.badges('m1')).toEqual(badges)
    expect(await store.closedDays('m1')).toEqual([])
    expect(await store.minutesSince('m1', at('00:00'))).toBe(0)
    expect(store.completions).toEqual([])
    const p = await profile(store, photos, ME, at('09:07'))
    expect(p.outcome === 'profile' && [p.profile.streak.count, p.profile.points.move]).toEqual([1, 5])
  })
})

describe('her Journal', () => {
  it('shows ticks and own activities together, newest first, in her words', async () => {
    const store = setup(), photos = createMemoryPhotoStore()
    const p = await plan(store, at('09:00'))
    await add(store, 'yoga at dawn', 'move', at('09:05'))
    await complete(store, ME, p.suggestions[0].id, {}, at('09:10'))
    await add(store, 'called my mum', 'meet_up', at('09:15'))
    const { entries } = await journal(store, photos, ME, at('10:00'))
    expect(entries.map((e) => [e.title, e.own])).toEqual([['called my mum', true], [p.suggestions[0].title, false], ['yoga at dawn', true]])
  })
  it('pages through both without losing or repeating one', async () => {
    const store = setup(), photos = createMemoryPhotoStore()
    const want: string[] = []
    for (let d = 1; d <= 25; d++) {
      const day = `2026-10-${String(d).padStart(2, '0')}`
      const p = await plan(store, at('09:00', day))
      await complete(store, ME, p.suggestions[0].id, {}, at('09:10', day))
      const { entry } = await add(store, `own ${d}`, 'move', at('09:20', day))
      want.push(entry.completionId)
    }
    want.push(...store.completions.map((c) => c.id))
    const got: string[] = []
    let before = at('09:00').toISOString(), more = true
    while (more) {
      const page = await journal(store, photos, ME, at('09:00'), before)
      got.push(...page.entries.map((e) => e.completionId))
      before = page.entries.at(-1)!.completedAt
      more = page.earlier
    }
    expect(got).toHaveLength(50)
    expect([...got].sort()).toEqual([...want].sort())
  })
})

describe('what Bestie learns (bestie-12)', () => {
  const picks = async (store: Store, now: Date, over: Record<string, unknown> = {}) => {
    const p = await plan(store, now, { focus: ['move'], minutes: 60, budgetAed: 300, ...over })
    return [...p.suggestions, ...p.choices].map((s) => s.slug)
  }
  const YOGA = ['yoga', 'yogahome', 'restyoga']
  it('is a new engine version', () => expect(BESTIE_ENGINE_VERSION).toBe('bestie-12'))
  it('does not suggest it again that day, with or without her Consent', async () => {
    for (const consents of [[], YES]) {
      const store = setup({ consents })
      await plan(store, at('08:00'), { focus: ['meal'] })
      await add(store, 'yoga', 'move', at('08:05'))
      for (const h of ['09', '10', '11', '12']) expect((await picks(store, at(`${h}:00`))).filter((s) => YOGA.includes(s))).toEqual([])
    }
  })
  it('lifts it from the next day with her Consent, and not without', async () => {
    const seen = async (consents: typeof YES) => {
      const store = setup({ consents })
      await plan(store, at('08:00', '2026-12-20'), { focus: ['meal'] })
      await add(store, 'yoga', 'move', at('08:05', '2026-12-20'))
      return (await picks(store, at('08:00', '2026-12-21'))).filter((s) => YOGA.includes(s)).length
    }
    expect(await seen(YES)).toBeGreaterThan(await seen([]))
  })
  it('learns only from the day she agreed', async () => {
    const late = setup({ consents: [{ ...YES[0], at: '2026-12-21T04:00:00Z' }] }), none = setup()
    for (const s of [late, none]) {
      await plan(s, at('08:00', '2026-12-20'), { focus: ['meal'] })
      await add(s, 'yoga', 'move', at('08:05', '2026-12-20'))
    }
    expect(await picks(late, at('09:00', '2026-12-21'))).toEqual(await picks(none, at('09:00', '2026-12-21')))
  })
  it('an undone one teaches nothing', async () => {
    const store = setup({ consents: YES }), clean = setup({ consents: YES })
    for (const s of [store, clean]) await plan(s, at('08:00', '2026-12-20'), { focus: ['meal'] })
    const { entry } = await add(store, 'yoga', 'move', at('08:05', '2026-12-20'))
    await undoOwn(store, createMemoryPhotoStore(), ME, entry.completionId, at('08:06', '2026-12-20'))
    expect(await picks(store, at('08:00', '2026-12-21'))).toEqual(await picks(clean, at('08:00', '2026-12-21')))
  })
  it('without focus (the old app) nothing changes', async () => {
    const run = async (own: boolean) => {
      const store = setup({ consents: YES })
      await plan(store, at('08:00', '2026-12-20'), { focus: ['meal'] })
      if (own) await add(store, 'yoga', 'move', at('08:05', '2026-12-20'))
      const p = await plan(store, at('08:00', '2026-12-21'), { focus: undefined, goal: 'unwind' })
      return p.suggestions.map((s) => s.slug)
    }
    expect(await run(true)).toEqual(await run(false))
  })
  it('is not offered as a swap that day either', async () => {
    const store = setup()
    const p = await plan(store, at('08:00'), { minutes: 120, budgetAed: 300 })
    await add(store, 'yoga', 'move', at('08:05'))
    const move = p.suggestions.find((s) => s.pillar === 'move')!
    const o = await swapOptions(store, ME, move.id, at('08:10'))
    expect(o.outcome === 'options' && o.options.filter((x) => YOGA.includes(x.slug))).toEqual([])
  })
})
