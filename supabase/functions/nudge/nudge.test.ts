import { describe, expect, it } from 'vitest'
import { dubaiToday, dueKind, messageFor, runNudge, tokenMatches, type Candidate, type NudgeDeps, type SendResult } from './nudge'
import type { DailyLine } from '../server/morning'

describe('dueKind', () => {
  const today = '2026-12-10'
  it.each([
    ['checked in today', '2026-12-10', null],
    ['1 day ago', '2026-12-09', 'daily'],
    ['6 days ago', '2026-12-04', 'daily'],
    ['7 days ago', '2026-12-03', 'miss_you'],
    ['8 days ago', '2026-12-02', null],
    ['never', null, null],
  ])('%s', (_n, last, kind) => expect(dueKind(last, today)).toBe(kind))
})

describe('dubaiToday', () => {
  it('is the Dubai date (UTC+4)', () => {
    expect(dubaiToday(new Date('2026-12-02T19:59:00Z'))).toBe('2026-12-02')
    expect(dubaiToday(new Date('2026-12-02T20:00:00Z'))).toBe('2026-12-03')
  })
})

describe('messageFor', () => {
  it('daily carries the line and opens the Day plan', () => {
    expect(messageFor('daily', 'Slow mornings count too.')).toEqual({ title: 'Your day is ready', body: 'Slow mornings count too.', url: '/plan' })
  })
  it('daily without a line still says something useful', () => {
    expect(messageFor('daily', null).body).toBe('Check in and Bestie will plan your day.')
  })
  it('miss_you', () => {
    expect(messageFor('miss_you', 'ignored')).toEqual({ title: 'Bestie misses you', body: 'Check in when you are ready. Your day is waiting.', url: '/plan' })
  })
  it('stays short enough for a lock screen', () => {
    for (const k of ['daily', 'miss_you'] as const) expect(messageFor(k, null).body.length).toBeLessThanOrEqual(90)
  })
})

describe('tokenMatches', () => {
  it('matches only the exact token, and never an empty one', () => {
    expect(tokenMatches('abc123', 'abc123')).toBe(true)
    expect(tokenMatches('abc124', 'abc123')).toBe(false)
    expect(tokenMatches('abc', 'abc123')).toBe(false)
    expect(tokenMatches(undefined, 'abc123')).toBe(false)
    expect(tokenMatches('', '')).toBe(false)
    expect(tokenMatches('x', undefined)).toBe(false)
  })
})

const line = (id: string, body: string): DailyLine => ({ id, body, author: 'ren', goal: null, pillar: null, energy: null, moment: 'any', showOn: null })
const cand = (member: string, sub: string, last: string | null): Candidate => ({
  subscriptionId: sub, memberId: member, endpoint: `https://push.example.test/${sub}`, p256dh: 'k', auth: 'a', lastCheckInDay: last,
})

function fakeDeps(cands: Candidate[], results: Record<string, SendResult> = {}, alreadySent: string[] = []) {
  const claimed: { memberId: string; day: string; kind: string }[] = []
  const sent: { sub: string; title: string; body: string }[] = []
  const ok: string[] = []
  const failed: string[] = []
  const removed: string[] = []
  const deps: NudgeDeps = {
    candidates: async () => cands,
    lines: async () => [line('l1', 'Slow mornings count too.')],
    claim: async (memberId, day, kind) => {
      if (alreadySent.includes(memberId) || claimed.some((c) => c.memberId === memberId)) return false
      claimed.push({ memberId, day, kind })
      return true
    },
    send: async (c, msg) => {
      sent.push({ sub: c.subscriptionId, title: msg.title, body: msg.body })
      return results[c.subscriptionId] ?? 'ok'
    },
    markOk: async (id) => void ok.push(id),
    markFailed: async (id) => void failed.push(id),
    remove: async (id) => void removed.push(id),
  }
  return { deps, claimed, sent, ok, failed, removed }
}

describe('runNudge', () => {
  const NOW = new Date('2026-12-10T03:30:00Z') // 07:30 Dubai
  it('sends the day line to each of her browsers, once per Member', async () => {
    const f = fakeDeps([cand('m1', 's1', '2026-12-09'), cand('m1', 's2', '2026-12-09')])
    const r = await runNudge(f.deps, NOW)
    expect(f.claimed).toEqual([{ memberId: 'm1', day: '2026-12-10', kind: 'daily' }])
    expect(f.sent.map((s) => s.sub)).toEqual(['s1', 's2'])
    expect(f.sent[0]).toMatchObject({ title: 'Your day is ready', body: 'Slow mornings count too.' })
    expect(r).toEqual({ day: '2026-12-10', members: 1, sent: 2, gone: 0, failed: 0 })
  })
  it('sends "Bestie misses you" on the 7th quiet day, and nothing after', async () => {
    const f = fakeDeps([cand('m7', 's7', '2026-12-03'), cand('m8', 's8', '2026-12-02')])
    await runNudge(f.deps, NOW)
    expect(f.claimed.map((c) => [c.memberId, c.kind])).toEqual([['m7', 'miss_you']])
    expect(f.sent.map((s) => s.title)).toEqual(['Bestie misses you'])
  })
  it('skips a Member who checked in today, or was already sent today', async () => {
    const f = fakeDeps([cand('m0', 's0', '2026-12-10'), cand('m2', 's2', '2026-12-09')], {}, ['m2'])
    const r = await runNudge(f.deps, NOW)
    expect(f.sent).toEqual([])
    expect(r.members).toBe(0)
  })
  it('removes a browser the push service says is gone, and counts a failure', async () => {
    const f = fakeDeps([cand('m1', 'gone', '2026-12-09'), cand('m1', 'bad', '2026-12-09'), cand('m1', 'good', '2026-12-09')], { gone: 'gone', bad: 'failed' })
    const r = await runNudge(f.deps, NOW)
    expect(f.removed).toEqual(['gone'])
    expect(f.failed).toEqual(['bad'])
    expect(f.ok).toEqual(['good'])
    expect(r).toMatchObject({ sent: 1, gone: 1, failed: 1 })
  })
  it('one browser throwing does not stop the others', async () => {
    const f = fakeDeps([cand('m1', 's1', '2026-12-09'), cand('m2', 's2', '2026-12-09')])
    const send = f.deps.send
    f.deps.send = async (c, m) => (c.subscriptionId === 's1' ? Promise.reject(new Error('boom')) : send(c, m))
    const r = await runNudge(f.deps, NOW)
    expect(r).toMatchObject({ members: 2, sent: 1, failed: 1 })
    expect(f.failed).toEqual(['s1'])
  })
})
