import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadChanged, loadInputs, localDay, saveChanged, saveInputs, setUnlocked } from './state'
import { buildPlan, dropPick, type PlanInputs } from './engine'

const memoryStorage = () => {
  const m = new Map<string, string>()
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  }
}

beforeEach(() => {
  vi.stubGlobal('sessionStorage', memoryStorage())
  vi.stubGlobal('localStorage', memoryStorage())
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('loadInputs', () => {
  it('gives back what she answered, her focus in tap order', () => {
    const i: PlanInputs = { energy: 'Low', focus: ['meet_up', 'meal'], minutes: 30, budget: 0, area: 'JLT' }
    saveInputs(i)
    expect(loadInputs()).toEqual(i)
  })
  it('reads answers the old app saved earlier today, from this tab', () => {
    sessionStorage.setItem('wb_plan_inputs', JSON.stringify({ goals: ['Focus'] }))
    expect(loadInputs()).toEqual({ energy: 'Steady', focus: ['move', 'meal', 'mindset'], minutes: 60, budget: 100, area: '' })
  })
  it('and from the free day kept on this device', () => {
    localStorage.setItem('wb_free_day_unlocked', JSON.stringify({ email: 'a@example.test', day: localDay(), inputs: { goals: ['Connect'], area: 'JLT' } }))
    expect(loadInputs()).toMatchObject({ focus: ['move', 'meal', 'mindset', 'meet_up'], area: 'JLT' })
  })
  it('is null when she has not answered today', () => {
    expect(loadInputs()).toBeNull()
    setUnlocked('a@example.test')
    expect(loadInputs()).toBeNull()
  })
})

describe('what a visitor changed in her plan', () => {
  const i: PlanInputs = { energy: 'Steady', focus: ['meal'], minutes: 60, budget: 200, area: 'JLT' }
  const none = dropPick(buildPlan(i))
  it('is kept for the answers it was made for', () => {
    saveChanged(i, none)
    expect(loadChanged(i)).toEqual(none)
    expect(loadChanged({ ...i, minutes: 30 })).toBeNull()
  })
  it('goes when she checks in again, even with the same answers', () => {
    saveChanged(i, none)
    saveInputs(i)
    expect(loadChanged(i)).toBeNull()
  })
  it('does not outlast its day', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 24, 23, 0))
    saveChanged(i, none)
    vi.setSystemTime(new Date(2026, 11, 25, 7, 0))
    expect(loadChanged(i)).toBeNull()
  })
})
