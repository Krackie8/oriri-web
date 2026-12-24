import { describe, expect, it } from 'vitest'
import { OPTION_KEYS, VISITOR_VENUE_NOTE, buildPlan, presentOption, swapItem, type Energy, type Goal, type PlanInputs } from '@/wellness/bestie/engine'

// A fixed date keeps Dubai heat and sunset timing deterministic (January: not a hot month).
const WINTER = new Date('2026-01-15T09:00:00+04:00')
const base: PlanInputs = { energy: 'Steady', focus: ['move', 'meal', 'mindset'], minutes: 120, budget: 250, area: 'Downtown Dubai' }
const plan = (over: Partial<PlanInputs> = {}) => buildPlan({ ...base, ...over }, WINTER)

const ENERGIES: Energy[] = ['Low', 'Steady', 'High']
const DURATIONS = [30, 60, 120, 240, 480]
const WORKOUTS = ['matpilates', 'runclub', 'hotclass', 'reformer', 'strength', 'swim']
/** Top of an item's shown price range, e.g. "AED 90–140" → 140; "Free" → 0. */
const topPrice = (label: string) => (label === 'Free' ? 0 : Number(label.split('–')[1]))

describe('buildPlan: energy', () => {
  it('never suggests a workout when energy is Low (the lowest energy)', () => {
    for (const minutes of DURATIONS) {
      const ids = plan({ energy: 'Low', minutes }).items.map((x) => x.id)
      for (const workout of WORKOUTS) expect(ids).not.toContain(workout)
    }
  })

  it('always gives a Move, a Meal and a Mindset item', () => {
    for (const energy of ENERGIES)
      for (const minutes of DURATIONS) {
        const pillars = plan({ energy, minutes }).items.map((x) => x.pillar)
        expect(pillars).toEqual(expect.arrayContaining(['move', 'meal', 'mindset']))
      }
  })
})

describe('buildPlan: budget', () => {
  it('with a zero budget, everything is free', () => {
    for (const energy of ENERGIES)
      for (const minutes of DURATIONS) {
        const p = plan({ energy, minutes, budget: 0 })
        expect(p.total).toBe(0)
        expect(p.totalLabel).toBe('Free')
        for (const item of p.items) {
          expect(item.cost).toBe(0)
          expect(item.priceLabel).toBe('Free')
        }
      }
  })

  it('treats a negative budget as zero', () => {
    expect(plan({ budget: -50 }).totalLabel).toBe('Free')
  })

  it('never goes over budget, even at the top of every price range', () => {
    for (const budget of [50, 100, 250, 500, 1000])
      for (const energy of ENERGIES)
        for (const minutes of DURATIONS) {
          const items = plan({ energy, minutes, budget }).items
          expect(items.reduce((s, x) => s + topPrice(x.priceLabel), 0)).toBeLessThanOrEqual(budget)
        }
  })

  it('uses a generous budget for at least one paid pick', () => {
    expect(plan({ minutes: 240, budget: 1000 }).total).toBeGreaterThan(0)
  })
})

describe('buildPlan: time', () => {
  it('fills exactly the time she has', () => {
    for (const energy of ENERGIES)
      for (const minutes of DURATIONS) {
        const p = plan({ energy, minutes })
        expect(p.minutes).toBe(minutes)
        expect(p.items.reduce((s, x) => s + x.minutes, 0)).toBe(minutes)
      }
  })

  it('fits a short pick-me-up into the time she has, instead of stretching it to 30 minutes', () => {
    for (const energy of ENERGIES)
      for (const minutes of [5, 10, 15, 20, 25]) {
        const p = plan({ energy, minutes })
        expect(p.items.filter((x) => x.id !== 'rest').length, `${energy}/${minutes}`).toBeGreaterThan(0)
        expect(p.items.reduce((s, x) => s + x.minutes, 0), `${energy}/${minutes}`).toBe(minutes)
      }
  })

  it('keeps a short (30 min) day to Move, Meal and Mindset, with no paid picks', () => {
    for (const energy of ENERGIES) {
      const p = plan({ energy, minutes: 30, budget: 1000 })
      expect(p.items.filter((x) => x.id !== 'rest').map((x) => x.pillar).sort()).toEqual(['meal', 'mindset', 'move'])
      expect(p.total).toBe(0)
    }
  })
})

describe('buildPlan: goals', () => {
  it('adds a Meet up on a half day only when she picks Connect', () => {
    expect(plan({ minutes: 240, goals: ['Connect'] }).items.map((x) => x.pillar)).toContain('meetup')
    expect(plan({ minutes: 240, goals: ['Unwind'] }).items.map((x) => x.pillar)).not.toContain('meetup')
  })
})

describe('buildPlan: a visitor who picked Pillars', () => {
  it('gets the plan she would get without goals', () => {
    expect(plan({ minutes: 240 })).toEqual(plan({ minutes: 240, goals: [] }))
    const inputs = { ...base, minutes: 240 }
    const before = buildPlan(inputs, WINTER)
    expect(swapItem(inputs, before, before.items[0].id, [], WINTER)).not.toBeNull()
  })
})

describe('buildPlan: determinism', () => {
  it('gives the same plan for the same inputs and date', () => {
    expect(plan({ minutes: 240, goals: ['Glow'] })).toEqual(plan({ minutes: 240, goals: ['Glow'] }))
  })
})

describe('swapItem', () => {
  it('replaces one pick with a different one in the same Pillar, keeping time and budget', () => {
    const inputs = { ...base, minutes: 240 }
    const before = buildPlan(inputs, WINTER)
    const move = before.items.find((x) => x.pillar === 'move')!
    const after = swapItem(inputs, before, move.id, [], WINTER)!
    expect(after).not.toBeNull()
    const ids = after.items.map((x) => x.id)
    expect(ids).not.toContain(move.id)
    expect(after.items.filter((x) => x.pillar === 'move').length).toBeGreaterThan(0)
    expect(after.minutes).toBe(240)
    expect(after.items.reduce((s, x) => s + topPrice(x.priceLabel), 0)).toBeLessThanOrEqual(inputs.budget)
  })

  it('returns null when nothing else fits', () => {
    const inputs: PlanInputs = { ...base, minutes: 240, goals: ['Connect'] }
    const before = buildPlan(inputs, WINTER)
    const move = before.items.find((x) => x.pillar === 'move')!
    // She has passed on every other option, so there is nothing to swap it for.
    expect(swapItem(inputs, before, move.id, OPTION_KEYS, WINTER)).toBeNull()
  })

  it('never suggests Stepsisters (DEC-052)', () => {
    for (const goals of [['Connect'], ['Unwind'], []] as Goal[][])
      for (const minutes of [30, 60, 120, 240, 360]) {
        const p = buildPlan({ ...base, minutes, goals }, WINTER)
        expect(p.items.map((x) => `${x.id} ${x.title} ${x.venue}`).join(' ')).not.toMatch(/stepsister/i)
      }
  })

  it('returns null for an id that is not in the plan', () => {
    expect(swapItem(base, plan(), 'not-an-item', [], WINTER)).toBeNull()
  })
})

describe('why lines and prices (DEC-026)', () => {
  it('why line never names a catalogue price', () => {
    for (const energy of ENERGIES)
      for (const minutes of DURATIONS)
        for (const budget of [0, 100, 500]) {
          const whys = plan({ energy, minutes, budget }).items.map((x) => x.reason)
          for (const w of whys) expect(w).not.toMatch(/AED|free/i)
        }
    const p = plan({ budget: 500, minutes: 240 })
    expect(p.items.some((x) => x.reason.includes('Fits your budget.'))).toBe(true)
  })
})

describe('presentOption', () => {
  it('gives the quick Tea for Two item the episode links of Tea for Two', () => {
    expect(presentOption('teafortwoclip', 'Dubai Marina')).toEqual(presentOption('teafortwo', 'Dubai Marina'))
    expect(presentOption('teafortwoclip', 'Dubai Marina')?.links.length).toBeGreaterThan(0)
  })
  it('shows the two new Meets that need no place', () => {
    expect(presentOption('lovedonesdinner', 'JLT')).toEqual({
      venue: 'At home · or wherever you gather', links: [], priceLabel: 'Free',
      steps: ['Ask someone you love: "Dinner tonight?"', 'Phones in another room', 'Far away? Eat together on a call'],
    })
    expect(presentOption('callfamily', 'JLT')).toEqual({
      venue: 'On your phone', links: [], priceLabel: 'Free',
      steps: ['Pick someone you miss', 'Call, or leave a voice note', 'Ask about their day before you tell yours'],
    })
  })
})

/** Every distinct name the retired hard-coded venues.ts list carried (53 entries, 38 distinct). */
const RETIRED_VENUE_NAMES = ['Amara Spa', 'Baker & Spice', 'Bodytree Studio', 'Book Munch Café', 'Bounty Beets', 'Brunch & Cake', 'Comptoir 102', 'DRVN', 'DRYP', 'Dubai Ladies Club', 'Dubai Marina Walk', 'Dubai Water Canal walk', 'Exhale', 'F45 Training', 'Hamdan Sports Complex', 'Jones the Grocer', 'Kcal', 'Kinokuniya', 'Kite Beach', 'Magrudy’s', 'Mushrif Park', 'N.Bar', 'Palm West Beach boardwalk', 'Paus', 'Real Pilates', 'Safa Park', 'Samadhi Wellness', 'Saray Spa', 'SensAsia Urban Spa', 'Seva Experience', 'Seva Table', 'Talise Spa', 'Tips & Toes', 'Tom & Serg', 'Vybe', 'Wild & The Moon', 'Zabeel Park', 'Zen Yoga']

describe('visitor plans', () => {
  it('name no venue and never say Ren', () => {
    const areas = ['Downtown Dubai', 'Dubai Marina', 'Jumeirah', 'Somewhere else']
    let placeCards = 0
    for (const area of areas)
      for (const energy of ENERGIES)
        for (const minutes of DURATIONS)
          for (const budget of [0, 100, 500])
            for (const x of plan({ area, energy, minutes, budget }).items) {
              for (const name of RETIRED_VENUE_NAMES) expect(x.venue).not.toContain(name)
              expect(x.reason).not.toMatch(/\bRen\b/)
              expect(x.venue).not.toMatch(/\bRen\b/)
              if (x.venueNote) {
                placeCards++
                expect(x.venueNote).toBe(VISITOR_VENUE_NOTE)
              }
            }
    expect(placeCards).toBeGreaterThan(0)
  })
  it('shows the generic place for her area and the join line', () => {
    const p = plan({ area: 'Dubai Marina', budget: 500, minutes: 240 })
    const reformer = presentOption('reformer', 'Dubai Marina')
    expect(reformer?.venue).toBe('Reformer studio near Dubai Marina')
    expect(p.items.some((x) => x.venueNote === 'Join to see places near you')).toBe(true)
  })
})
