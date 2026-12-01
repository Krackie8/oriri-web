import { describe, expect, it } from 'vitest'
import { INVITE_COPY, joinedLine, RESET_WARNING } from './inviteView'

describe('joinedLine', () => {
  it('is encouraging when no one has joined yet', () => {
    expect(joinedLine(0)).toBe('No one has joined yet. Your link is ready whenever you are.')
  })
  it('is singular for one', () => {
    expect(joinedLine(1)).toBe('One friend has joined through you.')
  })
  it('is plural for more', () => {
    expect(joinedLine(3)).toBe('3 friends have joined through you.')
  })
})

describe('RESET_WARNING', () => {
  it('says the current link stops and friends who joined still count', () => {
    expect(RESET_WARNING).toBe('Want a fresh link? Your current one will stop working, but every friend who’s already joined still counts.')
  })
})

describe('INVITE_COPY', () => {
  it('shows the link only when copying failed', () => {
    expect(INVITE_COPY.copyFallback('https://www.oriri.me/join?ref=abcdefgh23')).toBe(
      'Here’s your link to share: https://www.oriri.me/join?ref=abcdefgh23',
    )
  })
  it('never names a city, a code or the words user, lead or waitlist', () => {
    const all = [...Object.values(INVITE_COPY).filter((v): v is string => typeof v === 'string'), RESET_WARNING, joinedLine(0), joinedLine(2)].join(' ')
    expect(all).not.toMatch(/dubai|\buser|\blead\b|waitlist|code/i)
  })
})
