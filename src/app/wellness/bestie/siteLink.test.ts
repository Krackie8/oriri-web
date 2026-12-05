import { describe, expect, it } from 'vitest'
import { normaliseWebsite, usableWebsite } from './siteLink'
import { validSuggestion } from './suggestForm'

describe('normaliseWebsite (R21)', () => {
  it('a bare domain becomes https', () => {
    expect(normaliseWebsite('karmayoga.ae')).toBe('https://karmayoga.ae')
    expect(normaliseWebsite('www.karmayoga.ae/classes')).toBe('https://www.karmayoga.ae/classes')
  })
  it('http becomes https, keeping host and path', () => {
    expect(normaliseWebsite('http://x.ae/p')).toBe('https://x.ae/p')
    expect(normaliseWebsite('HTTP://x.ae')).toBe('https://x.ae')
  })
  it('https is unchanged', () => {
    expect(normaliseWebsite('https://x.ae')).toBe('https://x.ae')
  })
  it('an upper-case https scheme is lower-cased, keeping host and path', () => {
    expect(normaliseWebsite('HTTPS://X.ae/P')).toBe('https://X.ae/P')
    expect(normaliseWebsite('Https://x.ae')).toBe('https://x.ae')
  })
  it('is trimmed, and empty stays empty', () => {
    expect(normaliseWebsite('  karmayoga.ae  ')).toBe('https://karmayoga.ae')
    expect(normaliseWebsite('   ')).toBe('')
    expect(normaliseWebsite('')).toBe('')
  })
  it('leaves another scheme alone, so it still fails validation', () => {
    expect(normaliseWebsite('ftp://x.ae')).toBe('ftp://x.ae')
  })
  it('instagram.com/x normalises, and the server still refuses the host', () => {
    expect(normaliseWebsite('instagram.com/x')).toBe('https://instagram.com/x')
  })
})

describe('the form validates the normalised link', () => {
  const f = { name: 'Karma', website: '', area: 'Dubai Marina', pillar: 'move' }
  it('accepts a bare domain once normalised', () => {
    expect(validSuggestion({ ...f, website: 'karmayoga.ae' })).toBe(true)
    expect(validSuggestion({ ...f, website: 'http://karmayoga.ae' })).toBe(true)
  })
  it('still refuses a refused host (Instagram) and garbage', () => {
    expect(validSuggestion({ ...f, website: 'instagram.com/x' })).toBe(false)
    expect(validSuggestion({ ...f, website: 'not a link' })).toBe(false)
  })
})

describe('usableWebsite', () => {
  it('accepts a venue site, bare or in full', () => {
    expect(usableWebsite('karmayoga.ae')).toBe(true)
    expect(usableWebsite('HTTPS://karmayoga.ae/classes')).toBe(true)
  })
  it('refuses credentials, a dotless host and a javascript: link', () => {
    expect(usableWebsite('https://a:b@karmayoga.ae')).toBe(false)
    expect(usableWebsite('https://karmayoga')).toBe(false)
    expect(usableWebsite('karmayoga')).toBe(false)
    expect(usableWebsite('javascript:alert(1)')).toBe(false)
  })
  it('refuses IP-literal hosts (v4 and v6) and localhost', () => {
    for (const v of ['https://127.0.0.1/', '10.0.0.1', 'https://0x7f.1/', 'https://[::1]/', 'https://[2001:db8::1]/x',
      'localhost', 'https://localhost./', 'https://app.localhost/']) expect(usableWebsite(v), v).toBe(false)
  })
  it('refuses a listing site whose terms forbid us', () => {
    expect(usableWebsite('https://www.timeoutdubai.com/x')).toBe(false)
    expect(usableWebsite('zomato.com/dubai/x')).toBe(false)
  })
})
