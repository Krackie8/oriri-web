import { describe, expect, it } from 'vitest'
import { chartPoints, levelBarPct, levelUpLine, profileScreen, shareMethod, shareText, toNextLine, withArticle, CHART_AXES, shareLink, nextTierLine } from './progressView'

const L = (move: number, meal: number, mindset: number, meet_up: number) => ({ move, meal, mindset, meet_up })

describe('chartPoints: the spider chart polygon', () => {
  it('puts the four Pillars on fixed axes: Move up, Meal right, Me Time down, Meet left', () => {
    expect(CHART_AXES).toEqual(['move', 'meal', 'mindset', 'meet_up'])
    expect(chartPoints(L(10, 10, 10, 10), 100)).toBe('100,0 200,100 100,200 0,100')
  })
  it('scales each Level along its axis, Level 1 near the centre', () => {
    expect(chartPoints(L(5, 0, 0, 0), 100)).toBe('100,50 100,100 100,100 100,100')
  })
  it('clamps anything outside 0..10', () => {
    expect(chartPoints(L(12, -1, 10, 10), 100)).toBe('100,0 100,100 100,200 0,100')
  })
})

describe('levelUpLine', () => {
  it('is null with nothing new', () => {
    expect(levelUpLine([])).toBeNull()
  })
  it('names the Pillar and the Level', () => {
    expect(levelUpLine([{ pillar: 'move', level: 3 }])).toBe('Move is now Level 3.')
    expect(levelUpLine([{ pillar: 'meal', level: 2 }, { pillar: 'meet_up', level: 2 }])).toBe('Meal is now Level 2, and Meet Level 2.')
  })
})

describe('toNextLine', () => {
  it('counts the points to the next Level, or says it is the top', () => {
    expect(toNextLine(40, 80, 2)).toBe('40 points to Level 3')
    expect(toNextLine(79, 80, 2)).toBe('1 point to Level 3')
    expect(toNextLine(2000, null, 10)).toBe('Top Level')
  })
})

describe('shareMethod', () => {
  it('shares the image through the phone when it can, and downloads it otherwise', () => {
    expect(shareMethod({ canShare: (d: { files?: File[] }) => !!d.files })).toBe('share')
    expect(shareMethod({ canShare: () => false })).toBe('download')
    expect(shareMethod({})).toBe('download')
  })
})

describe('profileScreen: what /profile shows for each reply', () => {
  it('her Profile for a Member, the sign-in page otherwise, and an error kept apart', () => {
    expect(profileScreen({ ok: true, data: { outcome: 'profile', profile: {} as never } })).toBe('member')
    expect(profileScreen({ ok: true, data: { outcome: 'signedOut' } })).toBe('guest')
    expect(profileScreen({ ok: true, data: { outcome: 'notJoined' } })).toBe('guest')
    expect(profileScreen({ ok: false, error: { status: 500, message: 'x' } as never })).toBe('error')
  })
})

describe('withArticle', () => {
  it('uses "an" before a vowel', () => {
    expect(withArticle('Iconic Balanced')).toBe('an Iconic Balanced')
    expect(withArticle('Glowing Nourisher')).toBe('a Glowing Nourisher')
  })
})

describe('the join link that goes with a shared Status', () => {
  it('points at Bestie on the live site, tagged so a share shows up in analytics, with nothing about her', () => {
    const u = new URL(shareLink())
    expect(u.origin + u.pathname).toBe('https://www.oriri.me/bestie')
    expect(Object.fromEntries(u.searchParams)).toEqual({ utm_source: 'status_share', utm_medium: 'share', utm_campaign: 'status' })
  })
  it('without a code it is the plain link', () => {
    expect(shareLink()).toBe('https://www.oriri.me/bestie?utm_source=status_share&utm_medium=share&utm_campaign=status')
  })
  it('with her code it carries ref', () => {
    expect(shareLink('abcdefgh23')).toBe('https://www.oriri.me/bestie?utm_source=status_share&utm_medium=share&utm_campaign=status&ref=abcdefgh23')
  })
  it('the share text names her Status and carries the link', () => {
    expect(shareText('Iconic Balanced')).toBe(`I’m now an Iconic Balanced on Oriri. Bestie plans my day around my energy, time and budget. Try it free: ${shareLink()}`)
  })
  it('the share text ends with the ref link when she has a code', () => {
    expect(shareText('Mover', 'abcdefgh23').endsWith(shareLink('abcdefgh23'))).toBe(true)
  })
})

describe('levelBarPct: the thin meter under each Level', () => {
  it('is the share of the way to the next Level', () => {
    expect(levelBarPct(3, 5)).toBe(60)
    expect(levelBarPct(0, 5)).toBe(0)
  })
  it('stops at 100', () => {
    expect(levelBarPct(9, 5)).toBe(100)
  })
  it('is full at the top Level', () => {
    expect(levelBarPct(4, null)).toBe(100)
  })
  it('is full when there is no step left to the next Level', () => {
    expect(levelBarPct(0, 0)).toBe(100)
    expect(levelBarPct(3, -1)).toBe(100)
  })
})

describe('nextTierLine: what brings her next Status', () => {
  it('names one Pillar, its Level and how many Levels are left', () => {
    expect(nextTierLine({ tier: 'radiant', pillars: ['meal'], level: 8, levelsToGo: 2 })).toBe('Next: Radiant. Reach Level 8 in Meal, 2 Levels to go.')
  })
  it('names both Pillars of a pair, and says 1 Level', () => {
    expect(nextTierLine({ tier: 'radiant', pillars: ['move', 'meal'], level: 6, levelsToGo: 1 })).toBe('Next: Radiant. Reach Level 6 in Move and Meal, 1 Level to go.')
  })
  it('counts Levels in any Pillar on the all-round route', () => {
    expect(nextTierLine({ tier: 'glowing', pillars: [], level: null, levelsToGo: 3 })).toBe('Next: Glowing. 3 more Levels in any Pillar.')
    expect(nextTierLine({ tier: 'iconic', pillars: [], level: null, levelsToGo: 1 })).toBe('Next: Iconic. 1 more Level in any Pillar.')
  })
  it('says nothing when there is no next tier', () => {
    expect(nextTierLine(null)).toBeNull()
  })
})
