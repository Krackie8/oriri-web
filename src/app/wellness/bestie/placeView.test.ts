import { describe, expect, it } from 'vitest'
import { placeMeta } from './placeView'

describe('placeMeta (Ren\'s places on Home)', () => {
  it('shows the area and never a price Ren typed (DEC-026)', () => {
    const meta = placeMeta({ area: 'Al Quoz', price: 'From AED 120' })
    expect(meta).toBe('Al Quoz')
    expect(meta).not.toMatch(/AED|free|\d/i)
  })

  it('is empty when there is no area, even with a price', () => {
    expect(placeMeta({ price: 'AED 40–80' })).toBe('')
  })
})
