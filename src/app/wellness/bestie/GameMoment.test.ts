import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MOMENT_MS, momentPlayer, type Moment } from './momentQueue'
import { plannedState, withoutGame } from './justPlanned'

// The repo has no DOM test library, so the timing GameMoment relies on is tested here, in momentPlayer, with fake timers.
const ring: Moment = { kind: 'ring', grade: 'full' }
const badge: Moment = { kind: 'badge', badge: { key: 'a', name: 'A', line: 'l', earnedAt: 'x' } }
const status: Moment = { kind: 'status', status: { shape: 's', tier: 'rising', name: 'N' } }

const setup = (queue: Moment[]) => {
  const shown: Moment[] = []
  const onEmpty = vi.fn()
  const p = momentPlayer(queue, (m) => shown.push(m), onEmpty)
  p.next()
  return { shown, onEmpty, p }
}

describe('momentPlayer (GameMoment timing)', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('shows the first card at once and advances after MOMENT_MS', () => {
    const { shown } = setup([ring, badge])
    expect(shown).toEqual([ring])
    vi.advanceTimersByTime(MOMENT_MS - 1)
    expect(shown).toEqual([ring])
    vi.advanceTimersByTime(1)
    expect(shown).toEqual([ring, badge])
  })

  it('a tap advances at once and restarts the clock', () => {
    const { shown, p } = setup([ring, badge])
    vi.advanceTimersByTime(500)
    p.next()
    expect(shown).toEqual([ring, badge])
    vi.advanceTimersByTime(MOMENT_MS - 1)
    expect(shown).toHaveLength(2)
  })

  it('a status card does not auto-advance', () => {
    const { shown, onEmpty, p } = setup([status, badge])
    vi.advanceTimersByTime(MOMENT_MS * 10)
    expect(shown).toEqual([status])
    expect(onEmpty).not.toHaveBeenCalled()
    p.next()
    expect(shown).toEqual([status, badge])
  })

  it('fires onEmpty once, after the last card', () => {
    const { onEmpty, p } = setup([ring])
    vi.advanceTimersByTime(MOMENT_MS)
    expect(onEmpty).toHaveBeenCalledTimes(1)
    p.next()
    vi.advanceTimersByTime(MOMENT_MS * 5)
    expect(onEmpty).toHaveBeenCalledTimes(1)
  })

  it('stop (unmount) clears the pending timer', () => {
    const { shown, onEmpty, p } = setup([ring, badge])
    p.stop()
    expect(vi.getTimerCount()).toBe(0)
    vi.advanceTimersByTime(MOMENT_MS * 5)
    expect(shown).toEqual([ring])
    expect(onEmpty).not.toHaveBeenCalled()
  })
})

describe('withoutGame', () => {
  it('drops game and keeps the arrival marker and first-breath flag', () => {
    const state = { justPlanned: true, firstBreathDone: true, game: { ring: { closed: false, grade: null }, newBadges: [] } }
    expect(withoutGame(state)).toEqual({ justPlanned: true, firstBreathDone: true })
    expect(plannedState(withoutGame(state)).game).toBeUndefined()
  })
  it('leaves empty state alone', () => {
    expect(withoutGame(null)).toBeNull()
    expect(withoutGame(undefined)).toBeUndefined()
  })
})
