import { describe, expect, it } from 'vitest'
import { finishFirstBreath, finishMemberBreath, FIRST_BREATH_SECONDS, VISITOR_KEY, breathPhase, shouldOfferFirstBreath, withFirstBreath } from './firstBreath'
import type { PlanItem } from './engine'
import type { CompleteOutcome, GameProgress, Result } from '../functionClient'

const item = (id: string, minutes: number): PlanItem => ({
  id, pillar: 'move', label: 'Move', title: id, venue: '', reason: '', cost: 0, priceLabel: 'Free', minutes, links: [],
})

describe('shouldOfferFirstBreath', () => {
  it('offers a member only when the server says so and she did not see it as a visitor', () => {
    expect(shouldOfferFirstBreath({ isMember: true, offerFromServer: true, visitorSeen: false })).toBe(true)
    expect(shouldOfferFirstBreath({ isMember: true, offerFromServer: true, visitorSeen: true })).toBe(false)
    expect(shouldOfferFirstBreath({ isMember: true, offerFromServer: false, visitorSeen: false })).toBe(false)
    expect(shouldOfferFirstBreath({ isMember: true, visitorSeen: false })).toBe(false)
  })
  it('offers a visitor once', () => {
    expect(shouldOfferFirstBreath({ isMember: false, visitorSeen: false })).toBe(true)
    expect(shouldOfferFirstBreath({ isMember: false, visitorSeen: true })).toBe(false)
  })
})

describe('breathPhase', () => {
  it('breathes in for 4 s, holds for 2 s, breathes out for 4 s, with the seconds left', () => {
    expect(FIRST_BREATH_SECONDS).toBe(60)
    expect(breathPhase(0)).toEqual({ phase: 'in', secondsLeft: 60 })
    expect(breathPhase(3999).phase).toBe('in')
    expect(breathPhase(4500)).toEqual({ phase: 'hold', secondsLeft: 56 })
    expect(breathPhase(6000).phase).toBe('out')
    expect(breathPhase(10000).phase).toBe('in')
    expect(breathPhase(60000)).toEqual({ phase: 'in', secondsLeft: 0 })
    expect(breathPhase(90000).secondsLeft).toBe(0)
  })
})

describe('withFirstBreath', () => {
  it('adds one 0-minute Mindset slice with every PlanItem field once she has done it', () => {
    const items = [item('a', 20)]
    const out = withFirstBreath(items, true)
    expect(out).toHaveLength(2)
    expect(out[1]).toEqual({
      id: 'firstbreath', pillar: 'mindset', label: 'One minute with Bestie', title: 'One minute with Bestie',
      venue: 'Wherever you are', reason: 'One slow minute to start your day.', cost: 0, priceLabel: 'Free', minutes: 0, links: [],
    })
    expect(out.reduce((t, i) => t + i.minutes, 0)).toBe(20)
  })
  it('does not add it twice, and leaves the plan alone before she has done it', () => {
    const items = [item('a', 20)]
    expect(withFirstBreath(items, false)).toBe(items)
    expect(withFirstBreath(withFirstBreath(items, true), true)).toHaveLength(2)
  })
})

it('keeps the visitor key stable', () => expect(VISITOR_KEY).toBe('wb_first_breath_v1'))

describe('finishFirstBreath', () => {
  const game = { ring: { closed: false, grade: null, slicesDone: 1 }, newBadges: [] } as unknown as GameProgress
  const planned = { ok: true, data: { outcome: 'planned', game } } as unknown as Result<CompleteOutcome>
  const tooSoon = (readyAt: string) => ({ ok: true, data: { outcome: 'refused', reason: 'tooSoon', message: 'wait', readyAt } }) as Result<CompleteOutcome>

  it('hands back the game from the first answer', async () => {
    const calls: string[] = []
    const out = await finishFirstBreath(async () => (calls.push('done'), planned))
    expect(out).toBe(game)
    expect(calls).toHaveLength(1)
  })
  it('waits until readyAt on tooSoon and asks once more', async () => {
    const answers = [tooSoon('2026-12-18T10:00:03.000Z'), planned]
    const waits: number[] = []
    const out = await finishFirstBreath(async () => answers.shift()!, () => Date.parse('2026-12-18T10:00:01.000Z'), async (ms) => void waits.push(ms))
    expect(out).toBe(game)
    expect(waits).toEqual([2250])
    expect(answers).toHaveLength(0)
  })
  it('asks only twice, and never blocks her on a refusal, an error or a throw', async () => {
    let n = 0
    expect(await finishFirstBreath(async () => (n++, tooSoon('2026-12-18T10:00:00.000Z')), () => 0, async () => {})).toBeUndefined()
    expect(n).toBe(2)
    expect(await finishFirstBreath(async () => ({ ok: true, data: { outcome: 'refused', reason: 'notStarted', message: '' } }) as Result<CompleteOutcome>)).toBeUndefined()
    expect(await finishFirstBreath(async () => { throw new Error('offline') })).toBeUndefined()
  })
})

describe('finishMemberBreath', () => {
  const game = { ring: { closed: false, grade: null, slicesDone: 1 }, newBadges: [] } as unknown as GameProgress
  const planned = { ok: true, data: { outcome: 'planned', game } } as unknown as Result<CompleteOutcome>

  it('keeps the Check-in busy from before the call until she is taken to her day', async () => {
    const log: string[] = []
    let answer!: (r: Result<CompleteOutcome>) => void
    const pending = finishMemberBreath(
      (on) => log.push(`busy:${on}`),
      () => { log.push('done'); return new Promise((r) => { answer = r }) },
      (g) => log.push(g === game ? 'go:game' : 'go:none'),
    )
    await Promise.resolve()
    expect(log).toEqual(['busy:true', 'done'])
    answer(planned)
    await pending
    expect(log).toEqual(['busy:true', 'done', 'go:game'])
  })

  it('still takes her to her day when the call fails', async () => {
    const log: string[] = []
    await finishMemberBreath((on) => log.push(`busy:${on}`), async () => { throw new Error('offline') }, (g) => log.push(g ? 'go:game' : 'go:none'))
    expect(log).toEqual(['busy:true', 'go:none'])
  })
})
