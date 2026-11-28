import { describe, expect, it } from 'vitest'
import { itemMeta } from './swapView'

describe('itemMeta', () => {
  it('shows time and light, never a price', () => {
    const base = { minutes: 60, light: false, costAed: 120 }
    expect(itemMeta(base)).toBe('1 hr')
    expect(itemMeta({ ...base, costAed: 0 })).not.toMatch(/AED|Free/)
    expect(itemMeta({ ...base, minutes: 30, light: true })).toBe('30 min · light')
  })
})
