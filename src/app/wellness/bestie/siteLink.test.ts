import { describe, expect, it } from 'vitest'
import { normaliseWebsite } from './siteLink'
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
