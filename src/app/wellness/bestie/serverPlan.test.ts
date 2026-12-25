import { describe, expect, it } from 'vitest'
import { fromServerPlan, toServerCheckIn } from './serverPlan'
import type { Pillar } from '../functionClient/bestie'
import type { ServerDayPlan } from '../functionClient'

const plan: ServerDayPlan = {
  id: 'p1', date: '2026-11-16', engineVersion: 'bestie-1',
  checkIn: { energy: 'steady', minutes: 120, budgetAed: 250, goal: 'connect', area: 'Dubai Marina' },
  suggestions: [
    { id: 's1', slug: 'runclub', title: 'Community run club', pillars: ['move', 'meet_up'], minutes: 45, costAed: 0, light: false, outdoor: true,
      energyFit: ['steady', 'high'], why: 'Counts for Move + Meet up, and it saves time. Sunset is around 5:35pm.', newForYou: false },
    { id: 's2', slug: 'brunch', title: 'Slow brunch', pillars: ['meal'], minutes: 60, costAed: 140, light: false, outdoor: false,
      energyFit: ['low', 'steady', 'high'], why: 'New for you. Easy to do with a friend.', newForYou: true },
    { id: 's3', slug: 'reachout', title: "Message a Stepsister you haven't seen", pillars: ['meet_up'], minutes: 5, costAed: 0, light: true, outdoor: false,
      energyFit: ['low', 'steady', 'high'], why: 'Short on time today, so here is a light version. It still counts.', newForYou: false },
    { id: 's4', slug: 'not-in-code', title: "Ren's new pick", pillars: ['mindset'], minutes: 20, costAed: 0, light: false, outdoor: false,
      energyFit: ['low'], why: 'You said low energy, so this one is gentle.', newForYou: false },
  ],
}

describe('fromServerPlan', () => {
  it("shows Bestie's Suggestions with their why line, places and links from the engine's option", () => {
    const p = fromServerPlan(plan)
    expect(p.items.map((i) => i.id)).toEqual(['s1', 's2', 's3', 's4'])
    const run = p.items[0]
    expect(run.label).toBe('Move + Meet')
    expect(run.reason).toMatch(/Move \+ Meet up/)
    expect(run.venue).toMatch(/Dubai Marina/)
    expect(run.links[0]?.url).toMatch(/maps/i)
    expect(p.items[1].priceLabel).toMatch(/AED/)
    expect(p.items[1].label).toBe('Meal · new for you')
    expect(p.items[2].label).toBe('Meet · light')
  })

  it('carries what Completing needs: when it opens, a Reflection for Mindset, and her Completion (#72)', () => {
    const done = { completionId: 'c1', at: '2026-11-16T06:00:00Z' }
    const p = fromServerPlan({ ...plan, suggestions: plan.suggestions.map((s, k) => ({ ...s, readyAt: `2026-11-16T0${5 + k}:00:00Z`, done: k === 0 ? done : null })) })
    expect(p.items[0].proof).toEqual({ readyAt: '2026-11-16T05:00:00Z', needsReflection: false, done })
    expect(p.items[3].proof).toEqual({ readyAt: '2026-11-16T08:00:00Z', needsReflection: true, done: null })
  })

  it('still shows an item Ren added without a code entry', () => {
    const ren = fromServerPlan(plan).items[3]
    expect(ren).toMatchObject({ title: "Ren's new pick", pillar: 'mindset', priceLabel: 'Free', links: [] })
  })

  it('a place Suggestion carries its places and no typed-in venue', () => {
    const places = [{ id: 'p1', name: 'Reform Club', area: 'Dubai Marina', km: 0.8, mapsUrl: 'https://maps.example/p1' }];
    const p = fromServerPlan({
      ...plan,
      suggestions: [
        { ...plan.suggestions[0], places, placeScope: 'nearby', travelMin: 20, searchUrl: null },
        plan.suggestions[1],
      ],
    });
    expect(p.items[0]).toMatchObject({ venue: '', links: [], places, placeScope: 'nearby', travelMin: 20, searchUrl: null });
    expect(p.items[1].venue).not.toBe('');
    expect(p.items[1].links.length).toBeGreaterThan(0);
  });

  it('adds up time and spend', () => {
    const p = fromServerPlan(plan)
    expect(p.minutes).toBe(130)
    expect(p.total).toBe(140)
  })

  it('counts travel in the Member total, but not in the activity minutes', () => {
    const p = fromServerPlan({
      ...plan,
      suggestions: [{ ...plan.suggestions[0], places: [], placeScope: 'nearby', travelMin: 20, searchUrl: null }, ...plan.suggestions.slice(1)],
    })
    expect(p.minutes).toBe(150) // 130 activity minutes + 20 travel
    expect(p.items[0].minutes).toBe(plan.suggestions[0].minutes)
  })
})

describe('toServerCheckIn', () => {
  it('sends every Pillar she picked, in the order she tapped them, and no goal', () => {
    expect(toServerCheckIn({ energy: 'Low', focus: ['meet_up', 'move', 'meal'], minutes: 30, budget: 0, area: 'Deira' }))
      .toEqual({ energy: 'low', minutes: 30, budgetAed: 0, focus: ['meet_up', 'move', 'meal'], area: 'Deira' })
    expect(toServerCheckIn({ energy: 'High', focus: ['mindset'], minutes: 60, budget: 100, area: '' }))
      .toEqual({ energy: 'high', minutes: 60, budgetAed: 100, focus: ['mindset'] })
  })
})

describe('fromServerPlan, a plan for the Pillars she picked', () => {
  const [run, brunch, , podcast] = plan.suggestions
  const focused = (focus: Pillar[], over: Partial<ServerDayPlan>): ServerDayPlan =>
    ({ ...plan, engineVersion: 'bestie-11', checkIn: { ...plan.checkIn, goal: null, focus }, choices: [], note: null, ...over })

  it('files a card under the Pillar she picked, and names a second one only when she picked both', () => {
    const both = { ...run, pillar: 'meet_up' as const }
    expect(fromServerPlan(focused(['meet_up'], { suggestions: [both] })).items[0]).toMatchObject({ pillar: 'meetup', label: 'Meet' })
    expect(fromServerPlan(focused(['move', 'meet_up'], { suggestions: [{ ...run, pillar: 'move' }] })).items[0]).toMatchObject({ pillar: 'move', label: 'Move + Meet' })
  })

  it("one Pillar: Bestie's pick, the other recommendations, then the minute she took", () => {
    const breath = { ...podcast, id: 'fb', slug: 'firstbreath', choiceRank: null }
    const pick = { ...brunch, pillar: 'meal' as const, choiceRank: 1 }
    const others = [{ ...pick, id: 'c2', choiceRank: 2 }, { ...pick, id: 'c3', choiceRank: 3 }]
    const at = (suggestions: typeof plan.suggestions) => fromServerPlan(focused(['meal'], { suggestions, choices: others })).items.map((i) => [i.id, i.choiceRank])
    expect(at([breath, pick])).toEqual([['s2', 1], ['c2', 2], ['c3', 3], ['fb', null]])
    expect(at([breath])).toEqual([['c2', 2], ['c3', 3], ['fb', null]]) // the pick was retired
  })

  it('carries the note', () => {
    expect(fromServerPlan(focused(['move'], { suggestions: [], note: 'Move needs at least 10 minutes.' }))).toMatchObject({ items: [], note: 'Move needs at least 10 minutes.' })
  })

  it('drops the note about where her time went once a card it names is gone', () => {
    const pick = { ...brunch, pillar: 'meal' as Pillar }
    const breath = { ...podcast, id: 'fb', slug: 'firstbreath', pillars: ['mindset'] as Pillar[], pillar: 'mindset' as Pillar, choiceRank: null }
    const walk = { ...pick, id: 'w', pillars: ['move'] as Pillar[], pillar: 'move' as Pillar, choiceRank: null }
    const toast = { ...pick, id: 't', choiceRank: null }
    const both = { ...pick, id: 'd', pillars: ['meal', 'meet_up'] as Pillar[], choiceRank: null }
    const note = (suggestions: typeof plan.suggestions, text: string) => fromServerPlan(focused(['move', 'meal', 'meet_up'], { suggestions, note: text })).note
    const two = 'Move and Meal fill your 15 minutes. Save the rest for a longer day.'
    expect(note([walk, toast], two)).toBe(two)
    expect(note([toast], two)).toBeNull() // she skipped the walk
    expect(note([walk], two)).toBeNull()
    expect(note([], two)).toBeNull()
    const shared = 'Meal and Meet fill your 15 minutes. Save the rest for a longer day.'
    expect(note([both], shared)).toBe(shared) // one card, two Pillars
    // Her minute with Bestie is not a Me Time she asked for.
    expect(note([walk, breath], 'Move fills your 15 minutes. Save the rest for a longer day.')).toBe('Move fills your 15 minutes. Save the rest for a longer day.')
    expect(note([], "Bestie couldn't find Move or Meal ideas that fit. Try adding time, or pick something else.")).toContain("couldn't find")
  })

  it("asks for a thought when the server says so, and only an old server's plan goes by the Pillar", () => {
    const asks = (needsReflection?: boolean) =>
      fromServerPlan(focused(['mindset'], { suggestions: [{ ...podcast, pillar: 'mindset', ...(needsReflection === undefined ? {} : { needsReflection }) }] })).items[0].proof?.needsReflection
    expect(asks(false)).toBe(false) // a massage: the tick alone earns its points
    expect(asks(true)).toBe(true)
    expect(asks()).toBe(true)
  })

  it('still reads a plan from the old server', () => {
    const p = fromServerPlan(plan)
    expect(p.note).toBeNull()
    expect(p.items.map((i) => i.pillar)).toEqual(['move', 'meal', 'meetup', 'mindset'])
  })
})

describe('fromServerPlan, the first breath', () => {
  it('never asks for a Reflection on its Mindset slice', () => {
    const p = fromServerPlan({
      ...plan,
      suggestions: [
        plan.suggestions[3],
        { id: 'fb1', slug: 'firstbreath', title: 'One minute to breathe', pillars: ['mindset'], minutes: 0, costAed: 0, light: false, outdoor: false,
          energyFit: ['low', 'steady', 'high'], why: 'Your first minute.', newForYou: false },
      ],
    })
    expect(p.items[0].proof?.needsReflection).toBe(true)
    expect(p.items[1].proof?.needsReflection).toBe(false)
  })
})

it('carries how a pick felt, so it shows on every phone she uses (DEC-068)', () => {
  const p = fromServerPlan({ ...plan, suggestions: [{ ...plan.suggestions[0], feel: 'loved' }, plan.suggestions[1]] })
  expect(p.items.map((i) => i.feel)).toEqual(['loved', null])
})

describe('fromServerPlan, day to day', () => {
  const journalOn = (date: string) =>
    fromServerPlan({ ...plan, date, suggestions: [{ ...plan.suggestions[3], slug: 'journal' }] }).items[0].steps!
  it("asks different journal questions on seven days running, and the same ones all day", () => {
    const week = Array.from({ length: 7 }, (_, n) => journalOn(`2026-12-${21 + n}`))
    expect(new Set(week.map((s) => s.join())).size).toBe(7)
    for (const s of week) expect(s).toHaveLength(3)
    expect(journalOn('2026-12-21')).toEqual(week[0])
  })
  it('names no venue: a place activity reads the same generic place every day', () => {
    const walks = Array.from({ length: 14 }, (_, n) =>
      fromServerPlan({ ...plan, date: `2026-12-${10 + n}`, suggestions: [{ ...plan.suggestions[3], slug: 'walk' }] }).items[0].venue)
    expect(new Set(walks).size).toBe(1)
  })
})
