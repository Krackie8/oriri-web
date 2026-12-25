import { TIME_CHIPS } from './engine'
import { describe, expect, it } from 'vitest'
import { LOCALE } from './config'
import {
  ENERGY_SUB,
  STEP_TITLE,
  TIME_SUB,
  backTarget,
  canContinue,
  checkinEyebrow,
  filterAreas,
  noAreaMatch,
  parseBudget,
  statusLine,
  timeNote,
  type Draft,
} from './checkinFlow'

const AREAS = LOCALE.areas
const d: Draft = { energy: 'Steady', focus: ['move'], minutes: 120, budget: 180, area: 'JLT' }

describe('canContinue: each step needs its answer before moving on', () => {
  it('step 0 needs an energy', () => {
    expect(canContinue(0, { ...d, energy: undefined })).toBe(false)
    expect(canContinue(0, { ...d, energy: 'Steady' })).toBe(true)
  })
  it('step 1 needs at least one Pillar', () => {
    expect(canContinue(1, { ...d, focus: [] })).toBe(false)
    expect(canContinue(1, d)).toBe(true)
  })
  it('step 2 needs a time', () => {
    expect(canContinue(2, { ...d, minutes: 0 })).toBe(false)
    expect(canContinue(2, { ...d, minutes: 120 })).toBe(true)
  })
  it('step 3 needs a budget (Free counts) and an area', () => {
    expect(canContinue(3, { ...d, budget: null, area: 'JLT' })).toBe(false)
    expect(canContinue(3, { ...d, budget: 0, area: 'JLT' })).toBe(true)
    expect(canContinue(3, { ...d, budget: 0, area: '' })).toBe(false)
  })
})

describe('parseBudget', () => {
  it('keeps digits only, at most five, and an empty box is no budget', () => {
    expect(parseBudget('')).toBeNull()
    expect(parseBudget('0')).toBe(0)
    expect(parseBudget('18a0')).toBe(180)
    expect(parseBudget('1234567')).toBe(12345)
  })
})

describe('statusLine', () => {
  it('lists the answers so far once a step is complete, with budget 0 as Free', () => {
    expect(statusLine(3, { ...d, budget: 0 })).toBe(
      'Steady energy · Move · 2 hrs · Free · JLT',
    )
    expect(statusLine(3, d)).toBe('Steady energy · Move · 2 hrs · AED 180 · JLT')
  })
  it('shows only the answers up to the current step', () => {
    expect(statusLine(0, d)).toBe('Steady energy')
    expect(statusLine(1, { ...d, focus: ['mindset', 'meal'] })).toBe('Steady energy · Meal, Me Time')
  })
  it('asks for what is missing', () => {
    expect(statusLine(0, { ...d, energy: undefined })).toBe('Pick your energy to begin.')
    expect(statusLine(1, { ...d, focus: [] })).toBe('Pick at least one.')
    expect(statusLine(2, { ...d, minutes: 0 })).toBe('Choose how long you have.')
    expect(statusLine(3, { ...d, budget: null })).toBe('Pick a budget and an area.')
  })
})

describe('backTarget', () => {
  it('leaves the Check-in from the first step, and steps back otherwise', () => {
    expect(backTarget(0, false)).toBe('/')
    expect(backTarget(0, true)).toBe('/plan/day')
    expect(backTarget(2, true)).toBe('prev')
    expect(backTarget(1, false)).toBe('prev')
  })
  it('has no Back on the first step of the Bestie tab, except when checking in again', () => {
    expect(backTarget(0, false, true)).toBeNull()
    expect(backTarget(0, true, true)).toBe('/plan/day')
    expect(backTarget(1, false, true)).toBe('prev')
  })
})

describe('filterAreas', () => {
  it('matches case-insensitively and always keeps Somewhere else', () => {
    const r = filterAreas('marina', AREAS)
    expect(r).toContain('Dubai Marina')
    expect(r).toContain('Somewhere else')
  })
  it('falls back to Somewhere else alone', () => {
    expect(filterAreas('zzz', AREAS)).toEqual(['Somewhere else'])
  })
  it('lists every area for an empty search', () => {
    expect(filterAreas('  ', AREAS)).toEqual([...AREAS])
  })
  it('keeps the chosen area in the list whatever the search', () => {
    expect(filterAreas('zzz', AREAS, 'Dubai Marina')).toEqual(['Dubai Marina', 'Somewhere else'])
    expect(filterAreas('marina', AREAS, 'Dubai Marina').filter((a) => a === 'Dubai Marina')).toHaveLength(1)
  })
})

describe('noAreaMatch: the "No areas match" line', () => {
  it('shows when nothing but Somewhere else matches', () => {
    expect(noAreaMatch('zzz', AREAS)).toBe(true)
  })
  it('stays hidden while a real area matches, or the search is empty', () => {
    expect(noAreaMatch('marina', AREAS)).toBe(false)
    expect(noAreaMatch('  ', AREAS)).toBe(false)
  })
})

describe('copy', () => {
  it('has the energy lines', () => {
    expect(ENERGY_SUB).toEqual({ Low: 'Slow and restorative', Steady: 'Somewhere in the middle', High: 'Ready to build and push' })
  })
  it('asks for her focus', () => {
    expect(STEP_TITLE[1]).toEqual({ title: 'What would you like to focus on today?', sub: 'Pick as many as you like. Bestie plans around them.' })
  })
  it('says on step 3, her time, that only what fits is suggested', () => {
    expect(STEP_TITLE[2].sub).toBe('Bestie only suggests what fits.')
  })
  it('names only the Pillars she picked beside her time', () => {
    expect(timeNote(60, ['meal', 'move'])).toBe('Bestie will find Move and Meal ideas that fit 1 hr.')
    expect(timeNote(120, ['mindset'])).toBe('Bestie will find Me Time ideas that fit 2 hrs.')
    expect(timeNote(30, ['move'])).toBe('Bestie will find Move ideas that fit 30 min.')
    expect(timeNote(15, ['mindset'])).toBe('Bestie will find Me Time ideas that fit 15 min.')
    expect(timeNote(15, ['meet_up', 'meal', 'move'])).toBe('Bestie will find Move, Meal and Meet ideas that fit 15 min.')
  })
  it('reads as a sentence for every time tile and a typed time', () => {
    const said = [15, 30, 60, 120, 240, 45, 90].map((m) => timeNote(m, ['meal'])!.replace('Bestie will find Meal ideas that fit ', ''))
    expect(said).toEqual(['15 min.', '30 min.', '1 hr.', '2 hrs.', 'half a day.', '45 min.', '1 hr 30 min.'])
    expect(TIME_CHIPS[4].label).toBe('Half day') // the tile keeps its name
  })
  it('says nothing under 10 minutes, which Move needs', () => {
    for (const m of [5, 9]) expect(timeNote(m, ['move'])).toBeNull()
    expect(timeNote(10, ['move'])).toBe('Bestie will find Move ideas that fit 10 min.')
  })
  it('has a line under each time tile, starting with a 15-minute pick-me-up', () => {
    expect(TIME_SUB).toEqual({ 15: 'A pick-me-up', 30: 'A quick reset', 60: 'A little room', 120: 'A proper window', 240: 'Plenty of time' })
    expect(TIME_CHIPS.map((c) => c.label)).toEqual(['15 min', '30 min', '1 hr', '2 hrs', 'Half day'])
    for (const c of TIME_CHIPS) expect(TIME_SUB[c.minutes], c.label).toBeTruthy()
  })
  it('dates the first step in Dubai time', () => {
    // 22:30 UTC on 1 Dec is already 2 Dec in Dubai
    expect(checkinEyebrow(0, new Date('2026-12-01T22:30:00Z'))).toBe('Wed 2 Dec · Check-in')
    expect(checkinEyebrow(1)).toBe('Your focus')
    expect(checkinEyebrow(2)).toBe('Your time')
    expect(checkinEyebrow(3)).toBe('Last step')
  })
})
