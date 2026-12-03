import { describe, it, expect } from 'vitest'
import { currentTab } from './BottomTabBar'

describe('currentTab', () => {
  it('lights Bestie on the Bestie tab and the planner', () => {
    for (const p of ['/bestie', '/plan', '/plan/inputs', '/plan/day']) expect(currentTab(p)).toBe('bestie')
  })
  it('keeps the other tabs', () => {
    expect(currentTab('/')).toBe('home')
    expect(currentTab('/podcast')).toBe('podcast')
    expect(currentTab('/shop')).toBe('shop')
    expect(currentTab('/profile')).toBe('profile')
    expect(currentTab('/about')).toBe('home')
    expect(currentTab('/planet')).toBe('home')
    expect(currentTab('/bestiary')).toBe('home')
  })
})
