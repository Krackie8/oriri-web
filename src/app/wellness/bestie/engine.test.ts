import { describe, expect, it } from 'vitest'
import { OPTION_KEYS, OPTION_PILLARS, VISITOR_VENUE_NOTE, buildPlan, chooseItem, dropPick, presentOption, swapItem, type Energy, type PlanInputs, type PlanItem } from '@/wellness/bestie/engine'
import { FOCUSES, type Focus } from '@/wellness/bestie/focus'
import { withFirstBreath } from '@/wellness/bestie/firstBreath'
import { why as serverWhy } from '../../../../supabase/functions/server/bestie'
import { CATALOGUE_SEED } from '../../../../supabase/functions/server/catalogueSeed'

// A fixed date keeps Dubai heat and sunset timing deterministic (January: not a hot month).
const WINTER = new Date('2026-01-15T09:00:00+04:00')
const base: PlanInputs = { energy: 'Steady', focus: ['move', 'meal', 'mindset'], minutes: 120, budget: 250, area: 'Downtown Dubai' }
const plan = (over: Partial<PlanInputs> = {}) => buildPlan({ ...base, ...over }, WINTER)

const ENERGIES: Energy[] = ['Low', 'Steady', 'High']
const DURATIONS = [30, 60, 120, 240, 480]
const WORKOUTS = ['matpilates', 'runclub', 'hotclass', 'reformer', 'strength', 'swim']
/** Top of an item's shown price range, e.g. "AED 90–140" → 140; "Free" → 0. */
const topPrice = (label: string) => (label === 'Free' ? 0 : Number(label.split('–')[1]))

/** Every way to pick 1 to 4 Pillars, tapped in the shown order and in reverse. */
const FOCUS_SETS: Focus[][] = Array.from({ length: 15 }, (_, n) => FOCUSES.filter((_f, at) => (n + 1) & (1 << at)))
const TAPPED = [...FOCUS_SETS, ...FOCUS_SETS.filter((f) => f.length > 1).map((f) => [...f].reverse())]
const ROW: Record<Focus, PlanItem['pillar']> = { move: 'move', meal: 'meal', mindset: 'mindset', meet_up: 'meetup' }
/** The shortest activity in each Pillar. */
const QUICKEST: Record<Focus, number> = { move: 10, meal: 10, mindset: 5, meet_up: 5 }
const SUMMER = new Date('2026-07-15T09:00:00+04:00')

describe('buildPlan: only the Pillars she picked', () => {
  it('one card for each that fits, in the order she tapped them, inside her time and budget', () => {
    for (const now of [WINTER, SUMMER])
      for (const focus of TAPPED)
        for (const energy of ENERGIES)
          for (const minutes of [5, 10, 15, 20, 30, 45, 60, 120, 240, 480])
            for (const budget of [0, 50, 100, 200, 500, 1000]) {
              const at = `${focus}/${energy}/${minutes}/${budget}`
              const p = buildPlan({ ...base, focus, energy, minutes, budget }, now)
              const rows = p.items.map((x) => x.pillar)
              expect(rows, at).toEqual(focus.map((f) => ROW[f]).filter((r) => rows.includes(r)))
              expect(p.items.reduce((s, x) => s + x.minutes, 0), at).toBeLessThanOrEqual(minutes)
              expect(p.items.reduce((s, x) => s + topPrice(x.priceLabel), 0), at).toBeLessThanOrEqual(budget)
              // All of them when their shortest activities fit together, and always the first she tapped when it fits alone.
              if (focus.reduce((s, f) => s + QUICKEST[f], 0) <= minutes) expect(rows, at).toHaveLength(focus.length)
              if (QUICKEST[focus[0]] <= minutes) expect(rows[0], at).toBe(ROW[focus[0]])
              expect(p.note === null, at).toBe(rows.length === focus.length)
              if (focus.length > 1) expect(p.choices, at).toEqual([])
            }
  })

  it('never offers an activity that also covers a Pillar she left out, unless she picked Meet alone', () => {
    const shared = OPTION_KEYS.filter((k) => OPTION_PILLARS[k].length > 1)
    expect(shared.sort()).toEqual(['friendwalk', 'runclub', 'teafriend'])
    // With several Pillars each gets its own card. A shared activity could only help when those do not all fit, and it never fits then either.
    const shortestShared = Math.min(...shared.map((k) => CATALOGUE_SEED.find((i) => i.slug === k)!.durationMin))
    for (const focus of TAPPED)
      for (const energy of ENERGIES)
        for (const minutes of [5, 10, 15, 20, 25, 29, 30, 45, 60, 120, 480])
          for (const budget of [0, 100, 500]) {
            const p = plan({ focus, energy, minutes, budget })
            if (String(focus) !== 'meet_up') for (const x of [...p.items, ...p.choices!]) expect(shared, `${focus}/${minutes}`).not.toContain(x.id)
            if (p.note) expect(minutes, `${focus}/${energy}`).toBeLessThan(shortestShared)
          }
  })

  it('Meet beside another Pillar has something to swap to', () => {
    const inputs: PlanInputs = { ...base, focus: ['meal', 'meet_up'], minutes: 60, budget: 0 }
    const before = buildPlan(inputs, WINTER)
    const after = swapItem(inputs, before, before.items[1].id, [], WINTER)!
    expect([before.items[1].id, after.items[1].id].sort()).toEqual(['callfamily', 'reachout'])
    expect(plan({ focus: ['meal', 'meet_up'], minutes: 120, budget: 200 }).items[1]).toMatchObject({ id: 'coffeefriend', venueNote: VISITOR_VENUE_NOTE, priceLabel: 'AED 25–40' })
  })

  it('does not fill the time left over', () => {
    const p = plan({ focus: ['meal', 'meet_up'], minutes: 480, budget: 0 })
    expect(p.items).toHaveLength(2)
    expect(p.minutes).toBeLessThan(480)
  })

  it('never leads with a workout when energy is Low', () => {
    for (const focus of FOCUS_SETS)
      for (const minutes of DURATIONS) {
        const ids = plan({ focus, energy: 'Low', minutes }).items.map((x) => x.id)
        for (const workout of WORKOUTS) expect(ids).not.toContain(workout)
      }
  })

  it('names each card by its Pillar, as a Member reads it', () => {
    expect(plan({ focus: FOCUSES, minutes: 240 }).items.map((x) => x.label)).toEqual(['Move', 'Meal', 'Me Time', 'Meet'])
  })
})

describe('buildPlan: one Pillar', () => {
  const one = (f: Focus, over: Partial<PlanInputs> = {}) => {
    const p = plan({ focus: [f], ...over })
    return { p, all: [...p.items, ...(p.choices ?? [])] }
  }

  it('gives a pick and up to two more, each inside her time and budget, one of them free', () => {
    for (const f of FOCUSES)
      for (const energy of ENERGIES)
        for (const minutes of [10, 15, 30, 60, 120, 240, 480])
          for (const budget of [0, 100, 500, 1000]) {
            const at = `${f}/${energy}/${minutes}/${budget}`
            const { p, all } = one(f, { energy, minutes, budget })
            expect(p.items, at).toHaveLength(1)
            expect(all.length, at).toBeLessThanOrEqual(3)
            expect(new Set(all.map((x) => x.id)).size, at).toBe(all.length)
            expect(all.map((x) => x.choiceRank), at).toEqual([1, 2, 3].slice(0, all.length))
            for (const x of all) {
              expect(x.pillar, at).toBe(ROW[f])
              expect(x.minutes, at).toBeLessThanOrEqual(minutes)
              expect(topPrice(x.priceLabel), at).toBeLessThanOrEqual(budget)
            }
            expect(all.some((x) => x.priceLabel === 'Free'), at).toBe(true)
            expect([p.minutes, p.total], at).toEqual([p.items[0].minutes, p.items[0].cost]) // her choices are not counted
          }
  })

  it('Meet in 15 minutes is a message to a friend', () => {
    const { p } = one('meet_up', { minutes: 15 })
    expect(p.items.map((x) => x.id)).toEqual(['reachout'])
    expect(p.choices!.map((x) => x.id)).toEqual(['callfamily'])
  })

  it('Meet in half an hour also has tea and a walk with a friend', () => {
    expect(one('meet_up', { minutes: 30 }).all.map((x) => x.id).sort()).toEqual(['friendwalk', 'reachout', 'teafriend'])
  })

  it('Me Time can be a massage when there is time and money for one', () => {
    expect(one('mindset', { minutes: 120, budget: 500 }).all.map((x) => x.id)).toContain('massage')
  })

  it('says what is missing when nothing fits', () => {
    expect(one('move', { minutes: 5 }).p).toMatchObject({ items: [], choices: [], minutes: 0, note: 'Move needs at least 10 minutes. Add a little time, or pick something else.' })
  })
})

describe('buildPlan: a Pillar that had to wait', () => {
  it('says where her time went, and the one she tapped first goes first', () => {
    const p = plan({ focus: ['meal', 'move'], minutes: 15 })
    expect(p.items.map((x) => x.pillar)).toEqual(['meal'])
    expect(p.note).toBe('Your 15 minutes went to Meal. The rest can wait for a longer day.')
  })
})

describe('chooseItem', () => {
  const inputs: PlanInputs = { ...base, focus: ['meal'], minutes: 60, budget: 200 }
  const before = buildPlan(inputs, WINTER)
  const [second, third] = before.choices!

  it('makes that one her plan and puts the old one with the choices, best first', () => {
    const after = chooseItem(before, third.id)
    expect(after.items).toEqual([third])
    expect(after.choices).toEqual([before.items[0], second])
    expect([after.minutes, after.total]).toEqual([third.minutes, third.cost])
  })
  it('can be taken back', () => {
    expect(chooseItem(chooseItem(before, third.id), before.items[0].id)).toEqual(before)
  })
  it('leaves the plan alone for one that is not offered', () => {
    expect(chooseItem(before, 'massage')).toBe(before)
    expect(chooseItem(before, before.items[0].id)).toBe(before)
  })
  it('keeps the minute she took with Bestie', () => {
    const withBreath = { ...before, items: withFirstBreath(before.items, true) }
    expect(chooseItem(withBreath, second.id).items.map((x) => x.id)).toEqual([second.id, 'firstbreath'])
    expect(dropPick(withBreath)).toMatchObject({ items: [{ id: 'firstbreath' }], choices: [], minutes: 0 })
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

describe('buildPlan: determinism', () => {
  it('gives the same plan for the same inputs and date', () => {
    expect(plan({ minutes: 240 })).toEqual(plan({ minutes: 240 }))
  })
})

describe('swapItem', () => {
  it('replaces one pick with another of the same Pillar, inside her time and budget, whatever she swaps', () => {
    for (const focus of TAPPED.filter((f) => f.length > 1))
      for (const energy of ENERGIES)
        for (const minutes of [30, 60, 120, 480])
          for (const budget of [0, 100, 500]) {
            const inputs = { ...base, focus, energy, minutes, budget }
            const before = buildPlan(inputs, WINTER)
            for (const old of before.items) {
              const at = `${focus}/${energy}/${minutes}/${budget}/${old.id}`
              const after = swapItem(inputs, before, old.id, [], WINTER)
              if (!after) continue
              expect(after.items.map((x) => x.id), at).not.toContain(old.id)
              expect(after.items.map((x) => x.pillar), at).toEqual(before.items.map((x) => x.pillar))
              expect(after.minutes, at).toBeLessThanOrEqual(minutes)
              expect(after.items.reduce((s, x) => s + topPrice(x.priceLabel), 0), at).toBeLessThanOrEqual(budget)
              expect(after.note, at).toBe(before.note)
            }
          }
    const inputs = { ...base, minutes: 240 }
    const before = buildPlan(inputs, WINTER)
    for (const old of before.items) expect(swapItem(inputs, before, old.id, [], WINTER), old.id).not.toBeNull()
  })

  it('returns null when nothing else fits', () => {
    const inputs: PlanInputs = { ...base, minutes: 240 }
    const before = buildPlan(inputs, WINTER)
    // She has passed on every other option, so there is nothing to swap it for.
    expect(swapItem(inputs, before, before.items[0].id, OPTION_KEYS, WINTER)).toBeNull()
  })

  it('never suggests Stepsisters (DEC-052)', () => {
    for (const focus of FOCUS_SETS)
      for (const minutes of [30, 60, 120, 240, 360]) {
        const p = buildPlan({ ...base, minutes, focus }, WINTER)
        expect([...p.items, ...p.choices!].map((x) => `${x.id} ${x.title} ${x.venue}`).join(' ')).not.toMatch(/stepsister/i)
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
  })
  it('says what she asked for and that it fits her time, after a word on her energy', () => {
    const why = (focus: Focus[], over: Partial<PlanInputs> = {}) => plan({ focus, minutes: 60, budget: 0, ...over }).items[0].reason
    expect(why(['meal'])).toBe('You asked for Meal, and this fits your hour.')
    expect(why(['meet_up'], { minutes: 15 })).toBe('You asked for Meet, and this fits your 15 minutes.')
    expect(why(['move'], { energy: 'Low', minutes: 15 })).toBe('You said low energy, so no HIIT today. Gentle still counts. You asked for Move, and this fits your 15 minutes.')
  })
  it("says when it is for home because nothing nearby fits, as a Member's does", () => {
    const why = (over: Partial<PlanInputs>) => plan({ focus: ['meal'], minutes: 60, budget: 20, ...over }).items[0].reason
    const home = { slug: 'fridge', pillars: ['meal'], kind: 'meal', costAed: 0, light: false, outdoor: false, needsPlace: false } as unknown as Parameters<typeof serverWhy>[0]
    const input = { energy: 'steady', minutes: 60, budgetAed: 20, goal: null, focus: ['meal'], area: 'JLT' } as Parameters<typeof serverWhy>[1]
    expect(why({})).toBe(serverWhy(home, input, '2026-01-15', false, false, false, true))
    expect(why({})).toBe('Nothing nearby fits your time and budget, so here is one for home. You asked for Meal, and this fits your hour.')
    expect(why({ budget: 0 })).not.toContain('Nothing nearby') // she set no budget
    for (const x of plan({ focus: ['meal'], minutes: 60, budget: 100 }).choices!) expect(x.reason).not.toContain('Nothing nearby') // something does fit
    const walk = plan({ focus: ['move'], minutes: 60, budget: 20 })
    const outside = [...walk.items, ...walk.choices!].find((x) => x.id === 'walk')!
    expect(outside.reason).not.toContain('Nothing nearby')
    // Each Pillar is judged on her whole time and budget, not on what the others left.
    expect(plan({ focus: ['move', 'meal'], minutes: 60, budget: 60 }).items.map((x) => x.reason).join()).not.toContain('Nothing nearby')
  })
  it('never calls Me Time a Move, or an easy day a steady one', () => {
    for (const focus of FOCUS_SETS)
      for (const energy of ENERGIES)
        for (const minutes of DURATIONS)
          for (const budget of [100, 500, 1000]) {
            const p = plan({ focus, energy, minutes, budget })
            for (const x of [...p.items, ...p.choices!]) {
              expect(x.reason).not.toMatch(/counts as Move|Connect/)
              if (energy !== 'Steady') expect(x.reason).not.toContain('steady energy')
            }
          }
  })
})

describe('presentOption', () => {
  it('gives the quick Tea for Two item the episode links of Tea for Two', () => {
    expect(presentOption('teafortwoclip', 'Dubai Marina')).toEqual(presentOption('teafortwo', 'Dubai Marina'))
    expect(presentOption('teafortwoclip', 'Dubai Marina')?.links.length).toBeGreaterThan(0)
  })
  it("leaves a Member's cards for the visitor Meets as they were", () => {
    expect(presentOption('reachout', 'JLT')).toBeNull()
    expect(presentOption('coffeefriend', 'JLT')).toBeNull()
    expect(presentOption('teafriend', 'JLT')).toEqual({
      venue: 'At home · or over a call', links: [], priceLabel: 'Free',
      steps: ['Ask a friend, neighbour or flatmate: "Tea today?"', 'Make a drink and something small to eat', "Can't meet? Have it together on a call"],
    })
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
  it('give every pick something to follow: a link or steps', () => {
    for (const focus of FOCUS_SETS)
      for (const minutes of DURATIONS)
        for (const budget of [0, 500]) {
          const p = plan({ focus, minutes, budget })
          for (const x of [...p.items, ...p.choices!]) expect(x.links.length + (x.steps?.length ?? 0), x.id).toBeGreaterThan(0)
        }
  })
  it('shows the generic place for her area and the join line', () => {
    const p = plan({ area: 'Dubai Marina', budget: 500, minutes: 240 })
    const reformer = presentOption('reformer', 'Dubai Marina')
    expect(reformer?.venue).toBe('Reformer studio near Dubai Marina')
    expect(p.items.some((x) => x.venueNote === 'Join to see places near you')).toBe(true)
  })
})
