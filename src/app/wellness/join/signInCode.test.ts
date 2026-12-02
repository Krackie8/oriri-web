import { describe, expect, it } from 'vitest'
import { cleanCode, codeReady, signInCopy } from './signInCode'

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

describe('signInCopy', () => {
  it('in the browser, leads with the code and still mentions the link', () => {
    const c = signInCopy(false)
    expect(c.send).toBe('Email me a code')
    expect(c.sent('a@example.test')).toBe('We sent a code to a@example.test. Type it here, or use the link in the email.')
    expect(c.linkNote).toBeNull()
  })
  it('in the Home Screen app, asks for the code and says the link opens in Safari', () => {
    const c = signInCopy(true)
    expect(c.send).toBe('Email me a code')
    expect(c.sent('a@example.test')).toBe('We sent a code to a@example.test. Type it here to sign in to this app.')
    expect(c.linkNote).toContain('opens in Safari')
  })
})
