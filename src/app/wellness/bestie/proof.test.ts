import { describe, expect, it } from 'vitest'
import { fitWithin } from './photo'

describe('fitWithin: the size a photo is redrawn at', () => {
  it('keeps a small photo as it is', () => {
    expect(fitWithin(1200, 900)).toEqual({ width: 1200, height: 900 })
  })
  it('shrinks the longer side to 1600, keeping the shape', () => {
    expect(fitWithin(4032, 3024)).toEqual({ width: 1600, height: 1200 })
    expect(fitWithin(3024, 4032)).toEqual({ width: 1200, height: 1600 })
  })
  it('never goes below one pixel', () => {
    expect(fitWithin(10000, 2)).toEqual({ width: 1600, height: 1 })
  })
})
