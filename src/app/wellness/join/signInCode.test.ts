import { describe, expect, it } from 'vitest'
import { cleanCode, codeReady } from './signInCode'

describe('sign-in code', () => {
  it('keeps digits only, at most 8', () => {
    expect(cleanCode(' 123 456 ')).toBe('123456')
    expect(cleanCode('12-34-56-78-90')).toBe('12345678')
    expect(cleanCode('abc')).toBe('')
  })
  it('is ready at 6 to 8 digits', () => {
    expect(codeReady('12345')).toBe(false)
    expect(codeReady('123456')).toBe(true)
    expect(codeReady('12345678')).toBe(true)
    expect(codeReady('12a456')).toBe(false)
  })
})
