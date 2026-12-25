import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadChanged, loadInputs, localDay, saveChanged, saveInputs, saveSkipped, setUnlocked } from './state'
import { buildPlan, swapItem, type PlanInputs } from './engine'
import { dayKey, doneOn, saveToday, setDone, stats, weekRecap } from './tracker'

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
  const i: PlanInputs = { energy: 'Steady', focus: ['meal', 'move'], minutes: 60, budget: 200, area: 'JLT' }
  const before = buildPlan(i)
  const swapped = swapItem(i, before, before.items[0].id)!
  it('is kept for the answers it was made for', () => {
    saveChanged(i, swapped)
    expect(loadChanged(i)).toEqual(swapped)
    expect(loadChanged({ ...i, minutes: 30 })).toBeNull()
  })
  it('goes when she checks in again, even with the same answers', () => {
    saveChanged(i, swapped)
    saveInputs(i)
    expect(loadChanged(i)).toBeNull()
  })
  it('does not outlast its day', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 24, 23, 0))
    saveChanged(i, swapped)
    vi.setSystemTime(new Date(2026, 11, 25, 7, 0))
    expect(loadChanged(i)).toBeNull()
  })
})

describe('what is no longer fresh when she checks in', () => {
  const i: PlanInputs = { energy: 'Steady', focus: ['meal'], minutes: 60, budget: 200, area: 'JLT' }
  const cards = () => buildPlan(loadInputs()!).items.map((x) => x.id)
  it('is what she swapped out or ticked today, and it stays the same for every reload of that plan', () => {
    saveInputs(i)
    const first = cards()
    expect(first).toHaveLength(3)
    saveToday(buildPlan(loadInputs()!).items, i.focus)
    setDone(first[1], true)
    expect(cards()).toEqual(first) // a reload keeps the card she ticked
    saveSkipped([first[2]])
    saveInputs({ ...loadInputs()!, budget: 190 })
    const second = cards()
    expect(second).toContain(first[0])
    expect(second).not.toContain(first[1])
    expect(second).not.toContain(first[2])
    // Checking in once more, with her tick's card gone from the plan, does not bring it back.
    saveToday(buildPlan(loadInputs()!).items, i.focus)
    saveInputs(loadInputs()!)
    expect(cards()).toEqual(second)
  })
  it('a card ticked before she checked in again still counts in her streak, recap and Journal week', () => {
    saveInputs(i)
    const first = buildPlan(loadInputs()!).items
    saveToday(first, i.focus)
    setDone(first[0].id, true)
    saveInputs({ ...i, budget: 190 })
    const second = buildPlan(loadInputs()!).items
    expect(second.map((x) => x.id)).not.toContain(first[0].id)
    expect(saveToday(second, i.focus)).toEqual([]) // the new plan opens with nothing ticked
    expect(doneOn(dayKey())).toEqual({ done: 1, total: 1 })
    expect(stats()).toMatchObject({ streak: 1, weekDone: 1, daysThisWeek: 1 })
    expect(weekRecap()).toMatchObject({ daysActive: 1, done: 1, favourite: first[0].title })
  })
  it('is forgotten on another day', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 24, 9, 0))
    saveSkipped(['bowl'])
    saveInputs(i)
    expect(loadInputs()).toEqual({ ...i, stale: ['bowl'] })
    vi.setSystemTime(new Date(2026, 11, 25, 9, 0))
    expect(loadInputs()).toEqual(i)
  })
})
