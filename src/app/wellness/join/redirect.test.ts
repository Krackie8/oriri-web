import { describe, expect, it } from 'vitest'
import { joinRedirectUrl } from './redirect'

describe('joinRedirectUrl', () => {
  it.each([
    ['https://www.oriri.me', 'https://www.oriri.me/join'],
    ['https://oriri.me', 'https://oriri.me/join'],
    ['https://new.oriri.me', 'https://new.oriri.me/join'],
    ['http://localhost:8443', 'http://localhost:8443/join'],
  ])('sends %s back to its own /join', (origin, expected) => {
    expect(joinRedirectUrl(origin)).toBe(expected)
  })

  it.each(['https://evil.example', 'https://oriri.me.evil.example', 'http://www.oriri.me', 'http://localhost:9999', ''])(
    'never hands out a link on %s: falls back to www.oriri.me',
    (origin) => {
      expect(joinRedirectUrl(origin)).toBe('https://www.oriri.me/join')
    },
  )

  it('carries a valid invite code so another browser still credits the inviter', () => {
    expect(joinRedirectUrl('https://www.oriri.me', 'abcdefgh23')).toBe('https://www.oriri.me/join?ref=abcdefgh23')
  })

  it.each(['short', 'ABCDEFGH23', 'abcdefgh2l', 'abcdefgh23&x=1', '', null, undefined])('ignores an invalid invite code %s', (ref) => {
    expect(joinRedirectUrl('https://www.oriri.me', ref)).toBe('https://www.oriri.me/join')
  })

  it('still falls back for an unknown origin when a code is given', () => {
    expect(joinRedirectUrl('https://evil.example', 'abcdefgh23')).toBe('https://www.oriri.me/join?ref=abcdefgh23')
  })
})
