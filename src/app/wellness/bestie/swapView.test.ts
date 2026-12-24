import { describe, expect, it } from 'vitest'
import { choiceOf, choiceOfSwap, itemMeta } from './swapView'
import type { PlanItem } from './engine'
import type { SwapOption } from '../functionClient'

const base: SwapOption = {
  catalogueItemId: 'c1', slug: 'yoga', title: 'Yoga', pillars: ['move'], minutes: 60, costAed: 120, light: false, outdoor: false, why: 'Fits your budget.',
}

describe('itemMeta', () => {
  it('shows time and light, never a price', () => {
    expect(itemMeta(base)).toBe('1 hr')
    const free: SwapOption = { ...base, costAed: 0 }
    expect(itemMeta(free)).not.toMatch(/AED|free/i)
    expect(itemMeta(base)).not.toMatch(/AED|free|120/i)
    const light: SwapOption = { ...base, minutes: 30, light: true }
    expect(itemMeta(light)).toBe('30 min · light')
  })
})

describe('a row of the choice list', () => {
  it('gives a swap its reason, one of her choices only its time and whether it is new, and never a price', () => {
    expect(choiceOfSwap(base)).toEqual({ id: 'c1', title: 'Yoga', meta: '1 hr', why: 'Fits your budget.' })
    const item = { id: 's2', title: 'Juice', minutes: 15, light: false, travelMin: 20, reason: 'You asked for Meal.', cost: 35, priceLabel: 'AED 25–40' } as PlanItem
    expect(choiceOf(item)).toEqual({ id: 's2', title: 'Juice', meta: '15 min + about 20 min travel' })
    expect(choiceOf({ ...item, newForYou: true, travelMin: 0 }).meta).toBe('15 min · New for you')
    expect(choiceOf({ ...item, light: true, travelMin: 0 }).meta).toBe('15 min · light')
  })
})
