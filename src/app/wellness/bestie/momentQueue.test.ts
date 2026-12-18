import { describe, expect, it } from 'vitest'
import { MOMENT_MS, momentText, momentsFrom } from './momentQueue'
import type { GameProgress, Progress, StatusView } from '../functionClient'

const badge = (key: string) => ({ key, name: `Name ${key}`, line: `Line ${key}`, earnedAt: '2026-12-18T08:00:00Z' })
const status: StatusView = { shape: 'bloom', tier: 'glowing', name: 'Glowing Mover' }
const closedFull: GameProgress = { ring: { closed: true, grade: 'full' }, newBadges: [badge('a'), badge('b')] }
const progress: Progress = { levelUps: [{ pillar: 'move', level: 3 }, { pillar: 'meal', level: 2 }], moment: status }

describe('momentsFrom', () => {
  it('plays ring, then level-ups, then status, then badges', () => {
    expect(momentsFrom(progress, closedFull, false)).toEqual([
      { kind: 'ring', grade: 'full' },
      { kind: 'level', pillar: 'move', level: 3 },
      { kind: 'level', pillar: 'meal', level: 2 },
      { kind: 'status', status },
      { kind: 'badge', badge: badge('a') },
      { kind: 'badge', badge: badge('b') },
    ])
  })

  it('is empty when nothing happened', () => {
    expect(momentsFrom(null, null, false)).toEqual([])
    expect(momentsFrom({ levelUps: [], moment: null }, { ring: { closed: false, grade: 'light' }, newBadges: [] }, false)).toEqual([])
  })

  it('has no ring moment when the ring was already closed', () => {
    expect(momentsFrom(null, closedFull, true).map((m) => m.kind)).toEqual(['badge', 'badge'])
  })

  it('an undo reply (ring open, no badges) makes no moment', () => {
    expect(momentsFrom({ levelUps: [], moment: null }, { ring: { closed: false, grade: 'full' }, newBadges: [] }, true)).toEqual([])
  })

  it('a level-up is a moment of its own, with no ring needed', () => {
    expect(momentsFrom({ levelUps: [{ pillar: 'mindset', level: 2 }], moment: null }, null, false)).toEqual([
      { kind: 'level', pillar: 'mindset', level: 2 },
    ])
  })

  it('a closed ring without a grade makes no ring moment', () => {
    expect(momentsFrom(null, { ring: { closed: true, grade: null }, newBadges: [] }, false)).toEqual([])
  })

  it('plays the arrival game once: a first-breath badge, ring not closed', () => {
    expect(momentsFrom(null, { ring: { closed: false, grade: null }, newBadges: [badge('hello')] }, false)).toEqual([
      { kind: 'badge', badge: badge('hello') },
    ])
  })
})

describe('momentText', () => {
  it('words each moment', () => {
    expect(momentText({ kind: 'ring', grade: 'big' })).toEqual({ title: 'Big day', line: 'Your ring is closed.' })
    expect(momentText({ kind: 'badge', badge: badge('a') })).toEqual({ title: 'Name a', line: 'Line a' })
    expect(momentText({ kind: 'level', pillar: 'meet_up', level: 4 })).toEqual({ title: 'Meet up is now Level 4', line: '' })
  })
})

describe('MOMENT_MS', () => {
  it('stays within about a second and a half', () => expect(MOMENT_MS).toBe(1500))
})
