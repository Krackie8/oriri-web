import { describe, expect, it } from 'vitest'
import { choiceOfSwap, itemMeta } from './swapView'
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

it('a row of the Swap panel gives its reason, and never a price', () => {
  expect(choiceOfSwap(base)).toEqual({ id: 'c1', title: 'Yoga', meta: '1 hr', why: 'Fits your budget.' })
  expect(choiceOfSwap({ ...base, why: 'Fits the time you have.' }).why).toBe('')
})
