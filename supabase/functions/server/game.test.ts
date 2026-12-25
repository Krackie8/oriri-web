import { describe, expect, it } from 'vitest'
import {
  BADGES, DROP_CHANCE, GAME_LAUNCH, GRADE_BIG_AT, GRADE_FULL_AT, HOURS_MILESTONES, SURPRISE_POOL,
  dubaiDay, gradeOf, gradeRank, hoursKeys, ladderKeys, ringClosed, rollDrop, type DropContext,
} from './game'
import type { ClosedDay } from './bestie'

const ctx = (over: Partial<DropContext> = {}): DropContext => ({
  completedAt: new Date('2026-12-18T10:00:00+04:00'), pillars: [], outdoor: false, newForYou: false,
  earnsPoints: true, slug: 'walk', ...over,
})
const days = (grades: ClosedDay['grade'][]): ClosedDay[] => grades.map((grade, i) => ({ day: `2026-12-${String(i + 1).padStart(2, '0')}`, grade }))

describe('constants', () => {
  it('holds the agreed cut-offs', () => {
    expect([GRADE_FULL_AT, GRADE_BIG_AT, DROP_CHANCE]).toEqual([30, 90, 1 / 8])
    expect(HOURS_MILESTONES).toEqual([10, 25, 50, 100, 250])
    expect(GAME_LAUNCH).toBeInstanceOf(Date)
  })
})

describe('gradeOf', () => {
  it('cuts at 30 and 90 minutes', () => {
    expect([0, 29].map(gradeOf)).toEqual(['light', 'light'])
    expect([30, 89].map(gradeOf)).toEqual(['full', 'full'])
    expect(gradeOf(90)).toBe('big')
    expect(gradeOf(400)).toBe('big')
  })
  it('ranks light < full < big', () => {
    expect([gradeRank('light'), gradeRank('full'), gradeRank('big')]).toEqual([1, 2, 3])
  })
})

describe('dubaiDay', () => {
  it('splits at Dubai midnight', () => {
    expect(dubaiDay(new Date('2026-12-18T19:59:00Z'))).toBe('2026-12-18')
    expect(dubaiDay(new Date('2026-12-18T20:00:00Z'))).toBe('2026-12-19')
  })
})

describe('ringClosed', () => {
  it('needs a completion', () => {
    expect(ringClosed(['skipped', 'skipped'])).toBe(false)
    expect(ringClosed([])).toBe(false)
    expect(ringClosed(['completed', 'skipped'])).toBe(true)
    expect(ringClosed(['completed', 'shown'])).toBe(false)
    expect(ringClosed(['completed', 'accepted'])).toBe(false)
  })
  it('ignores swapped away and replaced Suggestions', () => {
    expect(ringClosed(['completed', 'swapped', 'replaced', 'not_picked'])).toBe(true)
  })
})

describe('ladderKeys', () => {
  it('counts Full and Big days on the Full ladder and Big days on the Big ladder', () => {
    const keys = ladderKeys(days(['big', 'full', 'full', 'full', 'full', 'light', 'full', 'full']))
    expect(keys).toEqual(expect.arrayContaining(['full_1', 'full_7', 'big_1']))
    expect(keys).not.toContain('big_7')
    expect(keys).not.toContain('full_30')
  })
  it('gives nothing for light days only', () => {
    expect(ladderKeys(days(Array(6).fill('light')))).toEqual([])
    expect(ladderKeys([])).toEqual([])
  })
  it('reaches the top rungs', () => {
    expect(ladderKeys(days(Array(100).fill('full')))).toEqual(['full_1', 'full_7', 'full_30', 'full_100'])
    expect(ladderKeys(days(Array(30).fill('big')))).toEqual(expect.arrayContaining(['big_1', 'big_7', 'big_30']))
  })
})

describe('hoursKeys', () => {
  it('opens a milestone at its hour', () => {
    expect(hoursKeys(599)).toEqual([])
    expect(hoursKeys(600)).toEqual(['hours_10'])
    expect(hoursKeys(15000)).toEqual(['hours_10', 'hours_25', 'hours_50', 'hours_100', 'hours_250'])
  })
})

describe('rollDrop', () => {
  const hit = () => 0
  it('is null when the Completion earns no points', () => {
    expect(rollDrop(ctx({ earnsPoints: false, newForYou: true }), new Set(), hit)).toBeNull()
  })
  it('is null for the first breath', () => {
    expect(rollDrop(ctx({ slug: 'firstbreath', newForYou: true }), new Set(), hit)).toBeNull()
  })
  it('is null when the roll misses', () => {
    expect(rollDrop(ctx({ newForYou: true }), new Set(), () => DROP_CHANCE)).toBeNull()
    expect(rollDrop(ctx({ newForYou: true }), new Set(), () => 0.99)).toBeNull()
  })
  it('is null when every eligible badge is earned', () => {
    expect(rollDrop(ctx({ newForYou: true }), new Set(['new_to_you']), hit)).toBeNull()
  })
  it('is null when nothing is eligible', () => {
    expect(rollDrop(ctx(), new Set(), hit)).toBeNull()
  })
  it('drops an eligible unearned badge on a hit', () => {
    expect(rollDrop(ctx({ newForYou: true }), new Set(), hit)).toBe('new_to_you')
    expect(rollDrop(ctx({ newForYou: true, outdoor: true, pillars: ['move'] }), new Set(['fresh_air']), hit)).toBe('new_to_you')
  })
  it('judges early_bird by the Dubai hour', () => {
    expect(rollDrop(ctx({ completedAt: new Date('2026-12-18T07:59:00+04:00') }), new Set(), hit)).toBe('early_bird')
    expect(rollDrop(ctx({ completedAt: new Date('2026-12-18T08:00:00+04:00') }), new Set(), hit)).toBeNull()
    // 03:00Z is 07:00 in Dubai
    expect(rollDrop(ctx({ completedAt: new Date('2026-12-18T03:00:00Z') }), new Set(), hit)).toBe('early_bird')
  })
  it('needs an outdoor Move for fresh_air', () => {
    expect(rollDrop(ctx({ outdoor: true, pillars: ['move'] }), new Set(), hit)).toBe('fresh_air')
    expect(rollDrop(ctx({ outdoor: false, pillars: ['move'] }), new Set(), hit)).toBeNull()
  })
  it('judges golden_hour from 17:00 to 18:59 Dubai', () => {
    expect(rollDrop(ctx({ completedAt: new Date('2026-12-18T16:59:00+04:00') }), new Set(), hit)).toBeNull()
    expect(rollDrop(ctx({ completedAt: new Date('2026-12-18T17:00:00+04:00') }), new Set(), hit)).toBe('golden_hour')
    expect(rollDrop(ctx({ completedAt: new Date('2026-12-18T18:59:00+04:00') }), new Set(), hit)).toBe('golden_hour')
    expect(rollDrop(ctx({ completedAt: new Date('2026-12-18T19:00:00+04:00') }), new Set(), hit)).toBeNull()
  })
  it('judges weekend_you by the Dubai day: Saturday and Sunday', () => {
    expect(rollDrop(ctx({ completedAt: new Date('2026-12-19T10:00:00+04:00') }), new Set(), hit)).toBe('weekend_you')
    expect(rollDrop(ctx({ completedAt: new Date('2026-12-20T10:00:00+04:00') }), new Set(), hit)).toBe('weekend_you')
    expect(rollDrop(ctx({ completedAt: new Date('2026-12-21T10:00:00+04:00') }), new Set(), hit)).toBeNull()
    // 21:00Z on Friday is 01:00 on Saturday in Dubai
    expect(rollDrop(ctx({ completedAt: new Date('2026-12-18T21:00:00Z') }), new Set(['early_bird']), hit)).toBe('weekend_you')
  })
  it('gives every Pillar its own surprise', () => {
    expect(rollDrop(ctx({ pillars: ['meal'] }), new Set(), hit)).toBe('nourished')
    expect(rollDrop(ctx({ pillars: ['mindset'] }), new Set(), hit)).toBe('quiet_mind')
    // A tick earns it, so the badge says nothing about writing anything down.
    expect(BADGES.find((b) => b.key === 'quiet_mind')?.line).toBe('You took a quiet moment for yourself.')
    expect(rollDrop(ctx({ pillars: ['meet_up'] }), new Set(), hit)).toBe('good_company')
    expect(rollDrop(ctx({ outdoor: true, pillars: ['move'] }), new Set(), hit)).toBe('fresh_air')
  })
})

describe('badge catalogue', () => {
  const used = [
    ...ladderKeys(days(Array(100).fill('big'))),
    ...hoursKeys(1e9),
    ...SURPRISE_POOL.map((p) => p.key),
    'hello_bestie', 'thats_me',
  ]
  it('lists every key once', () => {
    for (const key of used) expect(BADGES.filter((b) => b.key === key), key).toHaveLength(1)
    expect(new Set(BADGES.map((b) => b.key)).size).toBe(BADGES.length)
    expect(BADGES.length).toBe(new Set(used).size)
  })
  it('hides hours and surprise badges only', () => {
    for (const b of BADGES) expect(b.hidden, b.key).toBe(b.kind === 'hours' || b.kind === 'surprise')
  })
  it('has eight surprises, one for every Pillar among them', () => {
    expect(SURPRISE_POOL.map((p) => p.key)).toEqual([
      'early_bird', 'golden_hour', 'weekend_you', 'fresh_air', 'nourished', 'quiet_mind', 'good_company', 'new_to_you',
    ])
    for (const b of BADGES) expect(b.name.length && b.line.length).toBeGreaterThan(0)
  })
})

describe('badge words (12-19)', () => {
  const byKey = Object.fromEntries(BADGES.map((b) => [b.key, b]))
  it('the starting badges', () => {
    expect(byKey.hello_bestie).toMatchObject({ name: 'Hello, Bestie', line: 'Your first quiet minute with Bestie.' })
    expect(byKey.thats_me).toMatchObject({ name: "That's me", line: 'You put your photo on your card.' })
  })
  it('turn the hours into whole days', () => {
    expect(byKey.hours_100.line).toBe("That's more than four whole days of you.")
  })
  it('no line uses a dash or a hype word', () => {
    for (const b of BADGES) expect(`${b.name} ${b.line}`, b.key).not.toMatch(/[—–]|remarkable|wow|journey/i)
  })
})
