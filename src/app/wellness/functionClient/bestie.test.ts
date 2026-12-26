import { describe, expect, it } from 'vitest'
import { createFunctionClient, type FunctionClientEnv } from './client'
import { createFakeTransport, type FakeHandler } from './fakeTransport'
import type { CheckInInput, DayPlan } from './bestie'

const env = {} as unknown as FunctionClientEnv
const input: CheckInInput = { energy: 'steady', minutes: 120, budgetAed: 250, focus: ['meal', 'move'] }
const plan: DayPlan = {
  id: 'p1', date: '2026-11-16', engineVersion: 'bestie-1',
  checkIn: { energy: 'steady', minutes: 120, budgetAed: 250, goal: null, area: 'Dubai Marina' },
  suggestions: [{ id: 's1', slug: 'runclub', title: 'Community run club', pillars: ['move', 'meet_up'], minutes: 45, costAed: 0,
    light: false, outdoor: true, energyFit: ['steady', 'high'], why: 'Counts for Move + Meet up, and it saves time.', newForYou: false }],
}
const client = (routes: Record<string, FakeHandler>) => {
  const fake = createFakeTransport(routes)
  return { fake, fc: createFunctionClient({ transport: fake, getToken: async () => 'user-token', env }) }
}
const reply = (status: number, json: unknown): FakeHandler => () => ({ status, json })

describe('bestie.checkIn', () => {
  it('sends her Check-in to the edge function with her own token', async () => {
    const { fc, fake } = client({ 'POST /bestie/check-in': reply(200, { success: true, plan }) })
    await fc.bestie.checkIn(input)
    expect(fake.calls).toEqual([{ method: 'POST', path: '/bestie/check-in', body: input, form: undefined, token: 'user-token' }])
  })
  it('planned: returns the Day plan from the server', async () => {
    const { fc } = client({ 'POST /bestie/check-in': reply(200, { success: true, plan }) })
    expect(await fc.bestie.checkIn(input)).toEqual({ ok: true, data: { outcome: 'planned', plan } })
  })
  it('invalid: passes on what to fix', async () => {
    const { fc } = client({ 'POST /bestie/check-in': reply(400, { success: false, error: 'Please pick a budget.' }) })
    expect(await fc.bestie.checkIn(input)).toEqual({ ok: true, data: { outcome: 'invalid', message: 'Please pick a budget.' } })
  })
  it('notJoined and signedOut are outcomes, not errors', async () => {
    expect(await client({ 'POST /bestie/check-in': reply(409, { success: false, error: 'Join' }) }).fc.bestie.checkIn(input))
      .toEqual({ ok: true, data: { outcome: 'notJoined' } })
    expect(await client({ 'POST /bestie/check-in': reply(401, { success: false, error: 'Unauthorized' }) }).fc.bestie.checkIn(input))
      .toEqual({ ok: true, data: { outcome: 'signedOut' } })
  })
  it('a server failure stays an error', async () => {
    const r = await client({ 'POST /bestie/check-in': reply(500, { success: false, error: 'boom' }) }).fc.bestie.checkIn(input)
    expect(r.ok).toBe(false)
  })
})

describe('bestie.today', () => {
  it("returns today's plan, or none", async () => {
    expect(await client({ 'GET /bestie/plan/today': reply(200, { success: true, plan }) }).fc.bestie.today())
      .toEqual({ ok: true, data: { outcome: 'planned', plan } })
    expect(await client({ 'GET /bestie/plan/today': reply(200, { success: true, plan: null }) }).fc.bestie.today())
      .toEqual({ ok: true, data: { outcome: 'none' } })
    expect(await client({ 'GET /bestie/plan/today': reply(401, { success: false }) }).fc.bestie.today())
      .toEqual({ ok: true, data: { outcome: 'signedOut' } })
  })
})

describe('bestie.options, swap and skip (#71)', () => {
  const opt = { catalogueItemId: 'c2', slug: 'yoga', title: 'Yoga class', pillars: ['move'], minutes: 60, costAed: 120, light: false, outdoor: false, why: 'x' }
  it('options: up to three choices, or gone when the Suggestion is no longer open', async () => {
    const { fc, fake } = client({ 'GET /bestie/suggestions/s1/options': reply(200, { success: true, options: [opt] }) })
    expect(await fc.bestie.options('s1')).toEqual({ ok: true, data: { outcome: 'options', options: [opt] } })
    expect(fake.calls[0]).toMatchObject({ method: 'GET', path: '/bestie/suggestions/s1/options', token: 'user-token' })
    expect(await client({ 'GET /bestie/suggestions/s1/options': reply(404, { success: false }) }).fc.bestie.options('s1'))
      .toEqual({ ok: true, data: { outcome: 'gone' } })
  })
  it('swap: sends her pick and returns the new plan; a stale pick is notOffered', async () => {
    const { fc, fake } = client({ 'POST /bestie/suggestions/s1/swap': reply(200, { success: true, plan }) })
    expect(await fc.bestie.swap('s1', 'c2')).toEqual({ ok: true, data: { outcome: 'planned', plan } })
    expect(fake.calls[0]).toMatchObject({ method: 'POST', path: '/bestie/suggestions/s1/swap', body: { catalogueItemId: 'c2' } })
    expect(await client({ 'POST /bestie/suggestions/s1/swap': reply(400, { success: false }) }).fc.bestie.swap('s1', 'c9'))
      .toEqual({ ok: true, data: { outcome: 'notOffered' } })
  })
  it('skip: returns the plan without it; signedOut, notJoined and gone are outcomes; a 500 stays an error', async () => {
    expect(await client({ 'POST /bestie/suggestions/s1/skip': reply(200, { success: true, plan }) }).fc.bestie.skip('s1'))
      .toEqual({ ok: true, data: { outcome: 'planned', plan } })
    expect(await client({ 'POST /bestie/suggestions/s1/skip': reply(401, {}) }).fc.bestie.skip('s1')).toEqual({ ok: true, data: { outcome: 'signedOut' } })
    expect(await client({ 'POST /bestie/suggestions/s1/skip': reply(409, {}) }).fc.bestie.skip('s1')).toEqual({ ok: true, data: { outcome: 'notJoined' } })
    expect(await client({ 'POST /bestie/suggestions/s1/skip': reply(404, {}) }).fc.bestie.skip('s1')).toEqual({ ok: true, data: { outcome: 'gone' } })
    expect((await client({ 'POST /bestie/suggestions/s1/skip': reply(500, {}) }).fc.bestie.skip('s1')).ok).toBe(false)
  })
})

describe('bestie.feel (DEC-068)', () => {
  it('sends the feeling, or null to take it back, and says whether Bestie learns from it', async () => {
    const { fc, fake } = client({ 'POST /bestie/suggestions/s1/feel': reply(200, { success: true, learns: true }) })
    expect(await fc.bestie.feel('s1', 'loved')).toEqual({ ok: true, data: { outcome: 'saved', learns: true } })
    expect(fake.calls[0]).toMatchObject({ method: 'POST', path: '/bestie/suggestions/s1/feel', body: { feel: 'loved' }, token: 'user-token' })
    await fc.bestie.feel('s1', null)
    expect(fake.calls[1]).toMatchObject({ body: { feel: null } })
  })
  it('gone and signedOut are outcomes; a 500 stays an error', async () => {
    expect(await client({ 'POST /bestie/suggestions/s1/feel': reply(404, {}) }).fc.bestie.feel('s1', 'ok')).toEqual({ ok: true, data: { outcome: 'gone' } })
    expect(await client({ 'POST /bestie/suggestions/s1/feel': reply(401, {}) }).fc.bestie.feel('s1', 'ok')).toEqual({ ok: true, data: { outcome: 'signedOut' } })
    expect((await client({ 'POST /bestie/suggestions/s1/feel': reply(500, {}) }).fc.bestie.feel('s1', 'ok')).ok).toBe(false)
  })
})

describe('bestie.complete, undo, photos and the Journal (#72)', () => {
  it('complete: sends the Reflection and returns the plan', async () => {
    const { fc, fake } = client({ 'POST /bestie/suggestions/s1/complete': reply(200, { success: true, plan }) })
    expect(await fc.bestie.complete('s1', 'Rest is part of it')).toEqual({ ok: true, data: { outcome: 'planned', plan, progress: { levelUps: [], moment: null } } })
    expect(fake.calls[0]).toMatchObject({ method: 'POST', path: '/bestie/suggestions/s1/complete', body: { reflection: 'Rest is part of it' } })
  })
  it('complete: a refusal carries its reason and gentle message; tooSoon carries when it opens', async () => {
    const tooSoon = { success: false, reason: 'tooSoon', readyAt: '2026-11-20T05:45:00.000Z', error: 'Not quite yet.' }
    expect(await client({ 'POST /bestie/suggestions/s1/complete': reply(409, tooSoon) }).fc.bestie.complete('s1'))
      .toEqual({ ok: true, data: { outcome: 'refused', reason: 'tooSoon', message: 'Not quite yet.', readyAt: '2026-11-20T05:45:00.000Z' } })
    const capped = { success: false, reason: 'mealCapped', error: 'One Meal counts per mealtime.' }
    expect(await client({ 'POST /bestie/suggestions/s1/complete': reply(409, capped) }).fc.bestie.complete('s1'))
      .toEqual({ ok: true, data: { outcome: 'refused', reason: 'mealCapped', message: 'One Meal counts per mealtime.' } })
    const reflection = { success: false, reason: 'reflectionNeeded', error: 'Write one line.' }
    expect(await client({ 'POST /bestie/suggestions/s1/complete': reply(400, reflection) }).fc.bestie.complete('s1'))
      .toEqual({ ok: true, data: { outcome: 'refused', reason: 'reflectionNeeded', message: 'Write one line.' } })
  })
  it('complete: a 409 without a reason is notJoined; gone, signedOut and a 500 as elsewhere', async () => {
    expect(await client({ 'POST /bestie/suggestions/s1/complete': reply(409, { success: false, error: 'Join' }) }).fc.bestie.complete('s1'))
      .toEqual({ ok: true, data: { outcome: 'notJoined' } })
    expect(await client({ 'POST /bestie/suggestions/s1/complete': reply(404, {}) }).fc.bestie.complete('s1')).toEqual({ ok: true, data: { outcome: 'gone' } })
    expect(await client({ 'POST /bestie/suggestions/s1/complete': reply(401, {}) }).fc.bestie.complete('s1')).toEqual({ ok: true, data: { outcome: 'signedOut' } })
    expect((await client({ 'POST /bestie/suggestions/s1/complete': reply(500, {}) }).fc.bestie.complete('s1')).ok).toBe(false)
  })
  it('undo: returns the plan, or gone once the day has passed', async () => {
    const { fc, fake } = client({ 'POST /bestie/completions/c1/undo': reply(200, { success: true, plan }) })
    expect(await fc.bestie.undo('c1')).toEqual({ ok: true, data: { outcome: 'planned', plan, progress: { levelUps: [], moment: null } } })
    expect(fake.calls[0]).toMatchObject({ method: 'POST', path: '/bestie/completions/c1/undo' })
    expect(await client({ 'POST /bestie/completions/c1/undo': reply(404, {}) }).fc.bestie.undo('c1')).toEqual({ ok: true, data: { outcome: 'gone' } })
  })
  it('addPhoto: sends the JPEG as the body; a refusal passes its message on', async () => {
    const jpeg = new Blob([new Uint8Array([0xff, 0xd8])], { type: 'image/jpeg' })
    const { fc, fake } = client({ 'POST /bestie/completions/c1/photo': reply(200, { success: true }) })
    expect(await fc.bestie.addPhoto('c1', jpeg)).toEqual({ ok: true, data: { outcome: 'saved' } })
    expect(fake.calls[0]).toMatchObject({ method: 'POST', path: '/bestie/completions/c1/photo', blob: jpeg })
    expect(await client({ 'POST /bestie/completions/c1/photo': reply(413, { success: false, error: 'Too big.' }) }).fc.bestie.addPhoto('c1', jpeg))
      .toEqual({ ok: true, data: { outcome: 'refused', message: 'Too big.' } })
    expect(await client({ 'POST /bestie/completions/c1/photo': reply(415, { success: false, error: 'Please choose a photo.' }) }).fc.bestie.addPhoto('c1', jpeg))
      .toEqual({ ok: true, data: { outcome: 'refused', message: 'Please choose a photo.' } })
  })
  it('own activities: add, list, undo and photo, each at its own path', async () => {
    const entry = { completionId: 'o1', title: 'padel', pillars: ['move'], reflection: null, completedAt: '2026-12-26T05:00:00Z', photoUrl: null, own: true }
    const input = { id: 'o1', text: 'padel', pillar: 'move' as const }
    const { fc, fake } = client({ 'POST /bestie/own': reply(200, { success: true, entry, progress: { levelUps: [], moment: null } }) })
    expect(await fc.bestie.addOwn(input)).toEqual({ ok: true, data: { outcome: 'saved', entry, progress: { levelUps: [], moment: null } } })
    expect(fake.calls[0]).toMatchObject({ path: '/bestie/own', body: input })
    for (const status of [400, 429])
      expect(await client({ 'POST /bestie/own': reply(status, { success: false, error: 'Not today.' }) }).fc.bestie.addOwn(input)).toEqual({ ok: true, data: { outcome: 'refused', message: 'Not today.' } })
    expect((await client({ 'POST /bestie/own': reply(500, {}) }).fc.bestie.addOwn(input)).ok).toBe(false)
    expect(await client({ 'GET /bestie/own': reply(200, { success: true, entries: [entry] }) }).fc.bestie.own()).toEqual({ ok: true, data: [entry] })
    expect(await client({ 'POST /bestie/own/o1/undo': reply(200, { success: true }) }).fc.bestie.undoOwn('o1')).toEqual({ ok: true, data: { outcome: 'undone' } })
    expect(await client({ 'POST /bestie/own/o1/undo': reply(404, {}) }).fc.bestie.undoOwn('o1')).toEqual({ ok: true, data: { outcome: 'gone' } })
    expect(await client({ 'DELETE /bestie/own/o1/photo': reply(200, { success: true }) }).fc.bestie.deleteOwnPhoto('o1')).toEqual({ ok: true, data: { outcome: 'deleted' } })
  })
  it('deletePhoto and journal', async () => {
    expect(await client({ 'DELETE /bestie/completions/c1/photo': reply(200, { success: true }) }).fc.bestie.deletePhoto('c1'))
      .toEqual({ ok: true, data: { outcome: 'deleted' } })
    const entries = [{ completionId: 'c1', title: 'Sunset walk', pillars: ['move'], reflection: null, completedAt: '2026-11-20T15:00:00Z', photoUrl: null }]
    expect(await client({ 'GET /bestie/journal': reply(200, { success: true, entries }) }).fc.bestie.journal())
      .toEqual({ ok: true, data: { outcome: 'entries', entries, earlier: false } })
    expect(await client({ 'GET /bestie/journal?before=2026-11-20T15%3A00%3A00%2B00%3A00': reply(200, { success: true, entries, earlier: true }) }).fc.bestie.journal('2026-11-20T15:00:00+00:00'))
      .toEqual({ ok: true, data: { outcome: 'entries', entries, earlier: true } })
    expect(await client({ 'GET /bestie/journal': reply(401, {}) }).fc.bestie.journal()).toEqual({ ok: true, data: { outcome: 'signedOut' } })
  })
})

describe('bestie Levels, Status and the Profile (#73)', () => {
  const progress = { levelUps: [{ pillar: 'move', level: 2 }], moment: { shape: 'move', tier: 'rising', name: 'Rising Mover' } }
  it('complete and undo pass the progress through', async () => {
    expect(await client({ 'POST /bestie/suggestions/s1/complete': reply(200, { success: true, plan, progress }) }).fc.bestie.complete('s1'))
      .toEqual({ ok: true, data: { outcome: 'planned', plan, progress } })
    expect(await client({ 'POST /bestie/completions/c1/undo': reply(200, { success: true, plan, progress }) }).fc.bestie.undo('c1'))
      .toEqual({ ok: true, data: { outcome: 'planned', plan, progress } })
  })
  it('a reply without progress reads as no change', async () => {
    expect(await client({ 'POST /bestie/suggestions/s1/complete': reply(200, { success: true, plan }) }).fc.bestie.complete('s1'))
      .toEqual({ ok: true, data: { outcome: 'planned', plan, progress: { levelUps: [], moment: null } } })
  })
  it('morning: her card, notJoined, signedOut, and a failure stays an error (#74)', async () => {
    const card = {
      line: { text: 'Small and steady still counts.', by: 'bestie' },
      sky: { sunset: '5:31pm', hot: false, hint: 'Good season for outdoors · sunset 5:31pm' },
      meetUp: null,
      streak: { count: 2, todayDone: false, restUsedThisWeek: true, restDayYesterday: true },
    }
    const { fc, fake } = client({ 'GET /bestie/morning': reply(200, { success: true, card }) })
    expect(await fc.bestie.morning()).toEqual({ ok: true, data: { outcome: 'morning', card } })
    expect(fake.calls[0]).toMatchObject({ method: 'GET', path: '/bestie/morning' })
    expect(await client({ 'GET /bestie/morning': reply(409, { success: false, error: 'Join' }) }).fc.bestie.morning()).toEqual({ ok: true, data: { outcome: 'notJoined' } })
    expect(await client({ 'GET /bestie/morning': reply(401, { success: false, error: 'Unauthorized' }) }).fc.bestie.morning()).toEqual({ ok: true, data: { outcome: 'signedOut' } })
    expect((await client({ 'GET /bestie/morning': reply(500, { success: false, error: 'Could not load your morning.' }) }).fc.bestie.morning()).ok).toBe(false)
  })

  it('profile: her Profile, notJoined, or signedOut', async () => {
    const profile = {
      levels: { move: 2, meal: 5, mindset: 2, meet_up: 1 }, levels30: { move: 1, meal: 5, mindset: 1, meet_up: 1 },
      points: { move: 40, meal: 300, mindset: 30, meet_up: 0 }, nextAt: { move: 80, meal: 450, mindset: 80, meet_up: 30 },
      status: { shape: 'meal', tier: 'glowing', name: 'Glowing Clean Eater' }, moments: [],
    }
    const { fc, fake } = client({ 'GET /bestie/profile': reply(200, { success: true, profile }) })
    expect(await fc.bestie.profile()).toEqual({ ok: true, data: { outcome: 'profile', profile } })
    expect(fake.calls[0]).toMatchObject({ method: 'GET', path: '/bestie/profile' })
    expect(await client({ 'GET /bestie/profile': reply(409, {}) }).fc.bestie.profile()).toEqual({ ok: true, data: { outcome: 'notJoined' } })
    expect(await client({ 'GET /bestie/profile': reply(401, {}) }).fc.bestie.profile()).toEqual({ ok: true, data: { outcome: 'signedOut' } })
    expect((await client({ 'GET /bestie/profile': reply(500, {}) }).fc.bestie.profile()).ok).toBe(false)
  })
})

describe('bestie.suggest', () => {
  const input = { name: 'Studio Nine', website: 'https://studionine.ae', area: 'Dubai Marina', pillar: 'move' as const }
  it('sends the suggestion with her own token, and thanks is an outcome', async () => {
    const { fc, fake } = client({ 'POST /bestie/suggest': reply(200, { success: true, result: 'thanks' }) })
    expect(await fc.bestie.suggest(input)).toEqual({ ok: true, data: { outcome: 'thanks' } })
    expect(fake.calls).toEqual([{ method: 'POST', path: '/bestie/suggest', body: input, form: undefined, token: 'user-token' }])
  })
  it('tooMany (429) and invalid (400) carry the server message; signedOut is an outcome', async () => {
    expect(await client({ 'POST /bestie/suggest': reply(429, { success: false, error: "That's 3 for today. Thank you! Send more tomorrow." }) }).fc.bestie.suggest(input))
      .toEqual({ ok: true, data: { outcome: 'tooMany', message: "That's 3 for today. Thank you! Send more tomorrow." } })
    expect(await client({ 'POST /bestie/suggest': reply(400, { success: false, error: 'Use the place\'s own website.' }) }).fc.bestie.suggest(input))
      .toEqual({ ok: true, data: { outcome: 'invalid', message: 'Use the place\'s own website.' } })
    expect(await client({ 'POST /bestie/suggest': reply(401, { success: false, error: 'Unauthorized' }) }).fc.bestie.suggest(input))
      .toEqual({ ok: true, data: { outcome: 'signedOut' } })
  })
  it('a server failure stays an error', async () => {
    expect((await client({ 'POST /bestie/suggest': reply(500, { success: false, error: 'boom' }) }).fc.bestie.suggest(input)).ok).toBe(false)
  })
})

describe('the daily game (step 1)', () => {
  const ring = { closed: true, grade: 'full' as const }
  const ringPlan: DayPlan = { ...plan, ring }
  const badge = { key: 'full-1', name: 'First full day', line: 'A whole day, done.', earnedAt: '2026-12-18T10:00:00.000Z' }
  const game = { ring, newBadges: [badge] }
  const progress = { levelUps: [], moment: null }

  it('check-in: the ring and offerFirstBreath come through; a reply without them still parses', async () => {
    expect(await client({ 'POST /bestie/check-in': reply(200, { success: true, plan: ringPlan, offerFirstBreath: true }) }).fc.bestie.checkIn(input))
      .toEqual({ ok: true, data: { outcome: 'planned', plan: ringPlan, offerFirstBreath: true } })
    expect(await client({ 'POST /bestie/check-in': reply(200, { success: true, plan }) }).fc.bestie.checkIn(input))
      .toEqual({ ok: true, data: { outcome: 'planned', plan } })
  })
  it('check-in: sawFirstBreath is sent only when true', async () => {
    const a = client({ 'POST /bestie/check-in': reply(200, { success: true, plan }) })
    await a.fc.bestie.checkIn({ ...input, sawFirstBreath: true })
    expect(a.fake.calls[0].body).toEqual({ ...input, sawFirstBreath: true })
    const b = client({ 'POST /bestie/check-in': reply(200, { success: true, plan }) })
    await b.fc.bestie.checkIn({ ...input, sawFirstBreath: false })
    expect(b.fake.calls[0].body).toEqual(input)
  })
  it('today: photoUrl rides beside the plan; absent when an older function does not send it', async () => {
    expect(await client({ 'GET /bestie/plan/today': reply(200, { success: true, plan: ringPlan, photoUrl: 'https://x/p.jpg' }) }).fc.bestie.today())
      .toEqual({ ok: true, data: { outcome: 'planned', plan: ringPlan, photoUrl: 'https://x/p.jpg' } })
    expect(await client({ 'GET /bestie/plan/today': reply(200, { success: true, plan }) }).fc.bestie.today())
      .toEqual({ ok: true, data: { outcome: 'planned', plan } })
  })
  it('complete, undo and skip pass the game through; without it they still parse', async () => {
    expect(await client({ 'POST /bestie/suggestions/s1/complete': reply(200, { success: true, plan: ringPlan, progress, game }) }).fc.bestie.complete('s1'))
      .toEqual({ ok: true, data: { outcome: 'planned', plan: ringPlan, progress, game } })
    expect(await client({ 'POST /bestie/completions/c1/undo': reply(200, { success: true, plan: ringPlan, progress, game }) }).fc.bestie.undo('c1'))
      .toEqual({ ok: true, data: { outcome: 'planned', plan: ringPlan, progress, game } })
    expect(await client({ 'POST /bestie/suggestions/s1/skip': reply(200, { success: true, plan: ringPlan, game }) }).fc.bestie.skip('s1'))
      .toEqual({ ok: true, data: { outcome: 'planned', plan: ringPlan, game } })
  })
  it('profile carries badges and photoUrl untouched', async () => {
    const profile = { levels: {}, badges: [badge], photoUrl: null }
    expect(await client({ 'GET /bestie/profile': reply(200, { success: true, profile }) }).fc.bestie.profile())
      .toEqual({ ok: true, data: { outcome: 'profile', profile } })
  })

  describe('first breath', () => {
    it('start: started or already; notJoined and signedOut are outcomes', async () => {
      const a = client({ 'POST /bestie/first-breath/start': reply(200, { success: true, outcome: 'started' }) })
      expect(await a.fc.bestie.firstBreathStart()).toEqual({ ok: true, data: { outcome: 'started' } })
      expect(a.fake.calls[0]).toMatchObject({ method: 'POST', path: '/bestie/first-breath/start', token: 'user-token' })
      expect(await client({ 'POST /bestie/first-breath/start': reply(200, { success: true, outcome: 'already' }) }).fc.bestie.firstBreathStart())
        .toEqual({ ok: true, data: { outcome: 'already' } })
      expect(await client({ 'POST /bestie/first-breath/start': reply(409, {}) }).fc.bestie.firstBreathStart()).toEqual({ ok: true, data: { outcome: 'notJoined' } })
      expect(await client({ 'POST /bestie/first-breath/start': reply(401, {}) }).fc.bestie.firstBreathStart()).toEqual({ ok: true, data: { outcome: 'signedOut' } })
      expect((await client({ 'POST /bestie/first-breath/start': reply(500, {}) }).fc.bestie.firstBreathStart()).ok).toBe(false)
    })
    it('done: returns the plan, progress and game like complete', async () => {
      const a = client({ 'POST /bestie/first-breath/done': reply(200, { success: true, plan: ringPlan, progress, game }) })
      expect(await a.fc.bestie.firstBreathDone()).toEqual({ ok: true, data: { outcome: 'planned', plan: ringPlan, progress, game } })
      expect(a.fake.calls[0]).toMatchObject({ method: 'POST', path: '/bestie/first-breath/done' })
    })
    it('done: tooSoon carries readyAt; notStarted is its own refusal; notFound maps to gone', async () => {
      expect(await client({ 'POST /bestie/first-breath/done': reply(409, { success: false, reason: 'tooSoon', readyAt: '2026-12-18T10:01:00Z', error: 'Not quite yet' }) }).fc.bestie.firstBreathDone())
        .toEqual({ ok: true, data: { outcome: 'refused', reason: 'tooSoon', message: 'Not quite yet', readyAt: '2026-12-18T10:01:00Z' } })
      expect(await client({ 'POST /bestie/first-breath/done': reply(409, { success: false, reason: 'notStarted', error: 'Start your minute first.' }) }).fc.bestie.firstBreathDone())
        .toEqual({ ok: true, data: { outcome: 'refused', reason: 'notStarted', message: 'Start your minute first.' } })
      expect(await client({ 'POST /bestie/first-breath/done': reply(404, {}) }).fc.bestie.firstBreathDone()).toEqual({ ok: true, data: { outcome: 'gone' } })
      expect(await client({ 'POST /bestie/first-breath/done': reply(401, {}) }).fc.bestie.firstBreathDone()).toEqual({ ok: true, data: { outcome: 'signedOut' } })
    })
  })

  describe('first name', () => {
    it('setName: puts the name; returns the tidied name, or null once removed', async () => {
      const a = client({ 'PUT /bestie/me/name': reply(200, { success: true, firstName: 'Sara' }) })
      expect(await a.fc.bestie.setName(' Sara ')).toEqual({ ok: true, data: { outcome: 'saved', firstName: 'Sara' } })
      expect(a.fake.calls[0]).toMatchObject({ method: 'PUT', path: '/bestie/me/name', body: { name: ' Sara ' } })
      expect(await client({ 'PUT /bestie/me/name': reply(200, { success: true, firstName: null }) }).fc.bestie.setName(''))
        .toEqual({ ok: true, data: { outcome: 'saved', firstName: null } })
    })
    it('setName: a refused name brings back its message; not Joined and signed out are outcomes', async () => {
      expect(await client({ 'PUT /bestie/me/name': reply(400, { success: false, reason: 'notAName', error: 'Please use letters only.' }) }).fc.bestie.setName('@sara'))
        .toEqual({ ok: true, data: { outcome: 'refused', message: 'Please use letters only.' } })
      expect(await client({ 'PUT /bestie/me/name': reply(409, {}) }).fc.bestie.setName('Sara')).toEqual({ ok: true, data: { outcome: 'notJoined' } })
      expect(await client({ 'PUT /bestie/me/name': reply(401, {}) }).fc.bestie.setName('Sara')).toEqual({ ok: true, data: { outcome: 'signedOut' } })
    })
  })

  describe('profile picture', () => {
    const jpeg = new Blob([new Uint8Array([0xff, 0xd8])], { type: 'image/jpeg' })
    it('setProfilePhoto: sends the blob; returns photoUrl and newBadges', async () => {
      const a = client({ 'POST /bestie/me/photo': reply(200, { success: true, photoUrl: 'https://x/me.jpg', newBadges: [badge] }) })
      expect(await a.fc.bestie.setProfilePhoto(jpeg)).toEqual({ ok: true, data: { outcome: 'saved', photoUrl: 'https://x/me.jpg', newBadges: [badge] } })
      expect(a.fake.calls[0]).toMatchObject({ method: 'POST', path: '/bestie/me/photo', blob: jpeg })
    })
    it('setProfilePhoto: an older reply without newBadges still saves; too large and not a JPEG are refusals', async () => {
      expect(await client({ 'POST /bestie/me/photo': reply(200, { success: true, photoUrl: null }) }).fc.bestie.setProfilePhoto(jpeg))
        .toEqual({ ok: true, data: { outcome: 'saved', photoUrl: null, newBadges: [] } })
      expect(await client({ 'POST /bestie/me/photo': reply(413, { success: false, reason: 'tooLarge', error: 'Too big' }) }).fc.bestie.setProfilePhoto(jpeg))
        .toEqual({ ok: true, data: { outcome: 'refused', message: 'Too big' } })
      expect(await client({ 'POST /bestie/me/photo': reply(415, { success: false, reason: 'notJpeg', error: 'Please choose a photo.' }) }).fc.bestie.setProfilePhoto(jpeg))
        .toEqual({ ok: true, data: { outcome: 'refused', message: 'Please choose a photo.' } })
      expect(await client({ 'POST /bestie/me/photo': reply(409, {}) }).fc.bestie.setProfilePhoto(jpeg)).toEqual({ ok: true, data: { outcome: 'notJoined' } })
    })
    it('deleteProfilePhoto: deleted, or gone when there is none', async () => {
      const a = client({ 'DELETE /bestie/me/photo': reply(200, { success: true }) })
      expect(await a.fc.bestie.deleteProfilePhoto()).toEqual({ ok: true, data: { outcome: 'deleted' } })
      expect(a.fake.calls[0]).toMatchObject({ method: 'DELETE', path: '/bestie/me/photo' })
      expect(await client({ 'DELETE /bestie/me/photo': reply(404, {}) }).fc.bestie.deleteProfilePhoto()).toEqual({ ok: true, data: { outcome: 'gone' } })
    })
  })
})

describe('bestie.placeTap and bestie.went', () => {
  it('placeTap posts the venue, or null for the search link', async () => {
    const { fc, fake } = client({ 'POST /bestie/suggestions/s1/place-tap': reply(200, { success: true }) })
    expect(await fc.bestie.placeTap('s1', 'p1')).toEqual({ ok: true, data: undefined })
    await fc.bestie.placeTap('s1', null)
    expect(fake.calls[0]).toMatchObject({ method: 'POST', path: '/bestie/suggestions/s1/place-tap', body: { placeId: 'p1' }, token: 'user-token' })
    expect(fake.calls[1]).toMatchObject({ body: { placeId: null } })
  })
  it('went posts a place, elsewhere, or a clear', async () => {
    const { fc, fake } = client({ 'POST /bestie/completions/c1/went': reply(200, { success: true }) })
    expect(await fc.bestie.went('c1', { placeId: 'p1' })).toEqual({ ok: true, data: undefined })
    await fc.bestie.went('c1', 'elsewhere')
    await fc.bestie.went('c1', null)
    expect(fake.calls.map((c) => [c.method, c.path, c.body])).toEqual([
      ['POST', '/bestie/completions/c1/went', { placeId: 'p1' }],
      ['POST', '/bestie/completions/c1/went', { elsewhere: true }],
      ['POST', '/bestie/completions/c1/went', { clear: true }],
    ])
  })
  it('a failure comes back as an error for the UI to ignore', async () => {
    expect((await client({ 'POST /bestie/suggestions/s1/place-tap': reply(500, {}) }).fc.bestie.placeTap('s1', 'p1')).ok).toBe(false)
    expect((await client({ 'POST /bestie/completions/c1/went': reply(404, {}) }).fc.bestie.went('c1', 'elsewhere')).ok).toBe(false)
  })
})
