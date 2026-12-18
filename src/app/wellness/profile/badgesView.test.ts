import { describe, expect, it } from 'vitest'
import { badgeShelf, LADDER_KEYS, LADDER_NAMES, withNewBadges } from './badgesView'
import { squareCrop } from '../bestie/photo'
import { BADGES } from '../../../../supabase/functions/server/game'
import type { BadgeView } from '../functionClient'

const got = (...keys: string[]): BadgeView[] => keys.map((key) => ({ key, name: key, line: '', earnedAt: '2026-12-18T08:00:00Z' }))

describe('badgeShelf: what she has and the next step on each ladder', () => {
  it('with nothing earned, offers the first Full and first Big day', () => {
    expect(badgeShelf([], LADDER_KEYS).nextLocked).toEqual(['full_1', 'big_1'])
  })
  it('moves a ladder on past what is earned', () => {
    expect(badgeShelf(got('full_1', 'full_7'), LADDER_KEYS).nextLocked).toEqual(['full_30', 'big_1'])
  })
  it('stops a ladder once it is finished', () => {
    const s = badgeShelf(got('full_1', 'full_7', 'full_30', 'full_100', 'big_1'), LADDER_KEYS)
    expect(s.nextLocked).toEqual(['big_7'])
  })
  it('never shows a hidden badge as locked, and keeps earned ones in the order given', () => {
    const earned = got('hours_10', 'early_bird', 'full_1')
    const s = badgeShelf(earned, LADDER_KEYS)
    expect(s.nextLocked.some((k) => k.startsWith('hours') || k === 'early_bird')).toBe(false)
    expect(s.earned).toEqual(earned)
  })
})

describe('the browser ladder matches the server', () => {
  it('has the same keys and names, in the same order, as the server ladder badges', () => {
    const server = BADGES.filter((b) => b.kind === 'ladder' && !b.hidden)
    expect(LADDER_KEYS).toEqual(server.map((b) => b.key))
    expect(LADDER_KEYS.map((k) => LADDER_NAMES[k])).toEqual(server.map((b) => b.name))
  })
})

describe('squareCrop: a centred square', () => {
  it('crops a landscape photo from the sides', () => {
    expect(squareCrop(1600, 1200)).toEqual({ sx: 200, sy: 0, side: 1200 })
  })
  it('crops a portrait photo from top and bottom', () => {
    expect(squareCrop(900, 1200)).toEqual({ sx: 0, sy: 150, side: 900 })
  })
  it('leaves a square alone', () => {
    expect(squareCrop(500, 500)).toEqual({ sx: 0, sy: 0, side: 500 })
  })
})

describe('withNewBadges: a badge earned on the Profile joins the shelf at once', () => {
  it('puts the new ones first', () => {
    expect(withNewBadges(got('hello_bestie'), got('thats_me')).map((b) => b.key)).toEqual(['thats_me', 'hello_bestie'])
  })
  it('never shows one twice', () => {
    expect(withNewBadges(got('thats_me', 'hello_bestie'), got('thats_me')).map((b) => b.key)).toEqual(['thats_me', 'hello_bestie'])
  })
  it('leaves the shelf as it was with nothing new', () => {
    const shelf = got('hello_bestie')
    expect(withNewBadges(shelf, [])).toBe(shelf)
  })
})
