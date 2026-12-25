import { describe, expect, it } from 'vitest'
import type { CatalogueItem } from './bestie.ts'
import { CATALOGUE_SEED, type Energy, type Pillar } from './catalogueSeed.ts'
import { allowedFor, filedUnder, FOCUS_PILLAR_NAME, focusNote, pickFocus, type Charge, type FocusSignals } from './focusPlan.ts'

const catalogue: CatalogueItem[] = CATALOGUE_SEED.map((i) => ({ ...i, id: `cat-${i.slug}` }))
const bySlug = (slug: string) => catalogue.find((i) => i.slug === slug)!
const ids = (...slugs: string[]) => new Set(slugs.map((s) => bySlug(s).id))
const only = (...slugs: string[]) => slugs.map(bySlug)

const ALL_PILLARS: Pillar[] = ['move', 'meal', 'mindset', 'meet_up']
const ENERGIES: Energy[] = ['low', 'steady', 'high']
const MINUTES = [5, 10, 15, 20, 30, 60, 120, 240]
const BUDGETS = [0, 40, 100, 200, 500]
const REACH_OUTS = catalogue.filter((i) => i.kind === 'reach_out').map((i) => i.slug)

/** Every way to tap one to four Pillars: the 15 focus sets, each in every order. */
const orders = (from: Pillar[]): Pillar[][] => from.flatMap((p) => [[p], ...orders(from.filter((q) => q !== p)).map((rest) => [p, ...rest])])
const TAP_ORDERS = orders(ALL_PILLARS)

/** An item fits at its own cost and minutes, plus `travel` when it is done at a place. */
const fitWith = (travel: number) => (i: CatalogueItem, money: number, minutes: number): Charge | null => {
  const charge = { cost: i.costAed, minutes: i.durationMin, travel: i.needsPlace ? travel : 0 }
  return charge.cost <= money && charge.minutes + charge.travel <= minutes ? charge : null
}
const signals = (over: Partial<FocusSignals> = {}): FocusSignals => ({
  energy: 'steady', minutes: 60, budgetAed: 200, hot: false, suits: () => 0, restingSince: () => null, passedOverRecently: () => false,
  out: new Set(), banned: new Set(), hardMoveStreak: false, fitIn: fitWith(0), ...over,
})
const timeOf = (c: Charge) => c.minutes + c.travel
const slugs = (picked: { item: CatalogueItem }[]) => picked.map((p) => p.item.slug)
const all = (r: ReturnType<typeof pickFocus>) => [...r.items, ...r.choices]

const DAYS: Record<string, Partial<FocusSignals>> = {
  'an ordinary day': {},
  'travel to every place': { fitIn: fitWith(20), hot: true },
  'after a reach-out, with a banned and a resting item': {
    out: ids(...REACH_OUTS, 'stretch'), banned: ids(...REACH_OUTS, 'stretch', 'walk', 'glowbowl'),
    restingSince: (i) => (i.slug === 'matpilates' || i.slug === 'journal' ? '2026-12-20' : null),
  },
}

describe.each(Object.entries(DAYS))('every focus, energy, time and budget: %s', (_, day) => {
  const wrong = { notAllowed: [] as string[], over: [] as string[], shared: [] as string[], unavailable: [] as string[], missed: [] as string[] }
  for (const focus of TAP_ORDERS) for (const energy of ENERGIES) for (const minutes of MINUTES) for (const budgetAed of BUDGETS) {
    const s = signals({ ...day, energy, minutes, budgetAed })
    const { items, choices } = pickFocus(catalogue, focus, s)
    const at = `${focus} ${energy} ${minutes} min AED ${budgetAed}`
    const picked = [...items, ...choices]
    const usable = (i: CatalogueItem) => i.energyFit.includes(energy) && !(i.light ? s.out : s.banned).has(i.id)
    if (picked.some((p) => !allowedFor(p.item, focus))) wrong.notAllowed.push(at)
    if (picked.some((p) => !usable(p.item))) wrong.unavailable.push(at)
    const time = items.reduce((t, p) => t + timeOf(p.charge), 0)
    const cost = items.reduce((t, p) => t + p.charge.cost, 0)
    if (time > minutes || cost > budgetAed || choices.some((c) => timeOf(c.charge) > minutes || c.charge.cost > budgetAed)) wrong.over.push(at)
    const filled = items.flatMap((p) => p.item.pillars)
    if (new Set(filled).size !== filled.length) wrong.shared.push(at)
    // An item could still add an empty Pillar, in what is left plus what the cards it stands in for take, if no other Pillar loses its card.
    const fitsStill = catalogue.filter((i) => {
      if (!allowedFor(i, focus) || !usable(i) || i.pillars.every((p) => filled.includes(p)) || (focus.length === 1 && items.length)) return false
      const replaced = items.filter((c) => c.item.pillars.some((p) => i.pillars.includes(p)))
      return replaced.every((c) => c.item.pillars.every((p) => i.pillars.includes(p)))
        && s.fitIn(i, replaced.reduce((t, c) => t + c.charge.cost, budgetAed - cost), replaced.reduce((t, c) => t + timeOf(c.charge), minutes - time)) !== null
    })
    if (fitsStill.length) wrong.missed.push(`${at}: ${fitsStill.map((i) => i.slug)}`)
  }

  it('only what she picked', () => expect(wrong.notAllowed).toEqual([]))
  it('within her time, travel included, and her budget', () => expect(wrong.over).toEqual([]))
  it('no two cards share a Pillar', () => expect(wrong.shared).toEqual([]))
  it('nothing that is out, banned or wrong for her energy', () => expect(wrong.unavailable).toEqual([]))
  it('a picked Pillar is empty only when nothing fits', () => expect(wrong.missed).toEqual([]))
})

describe('every picked Pillar gets a turn', () => {
  it('in 15 minutes, the Pillar she tapped first has a card whenever anything of it fits', () => {
    const missing: string[] = []
    for (const [name, day] of Object.entries(DAYS)) for (const energy of ENERGIES) for (const focus of TAP_ORDERS.filter((o) => o.length > 1)) {
      const s = signals({ ...day, energy, minutes: 15 })
      const could = catalogue.some((i) => i.pillars.includes(focus[0]) && allowedFor(i, focus) && i.energyFit.includes(energy)
        && !(i.light ? s.out : s.banned).has(i.id) && s.fitIn(i, s.budgetAed, 15) !== null)
      if (could && !pickFocus(catalogue, focus, s).items.some((p) => p.item.pillars.includes(focus[0]))) missing.push(`${name}: ${focus} ${energy}`)
    }
    expect(missing).toEqual([])
  })

  it('Move and Meal both fit in 20 minutes', () => {
    expect(pickFocus(catalogue, ['move', 'meal'], signals({ minutes: 20 })).items.map((p) => p.pillar)).toEqual(['move', 'meal'])
  })

  it('all four fit in 25 minutes, the sum of their shortest light items', () => {
    for (const focus of TAP_ORDERS.filter((o) => o.length === 4)) {
      expect(pickFocus(catalogue, focus, signals({ minutes: 25 })).items.map((p) => p.pillar)).toEqual(focus)
    }
  })

  it('when time is too short for all, the one she tapped last goes without', () => {
    expect(pickFocus(catalogue, ['move', 'mindset', 'meal'], signals({ minutes: 15 })).items.map((p) => p.pillar)).toEqual(['move', 'mindset'])
    expect(pickFocus(catalogue, ['meal', 'mindset', 'move'], signals({ minutes: 15 })).items.map((p) => p.pillar)).toEqual(['meal', 'mindset'])
  })

  it('a Pillar whose shortest item cannot fit gives way to a shorter one tapped later', () => {
    expect(pickFocus(catalogue, ['meal', 'move', 'mindset'], signals({ minutes: 10 })).items.map((p) => p.pillar)).toEqual(['meal', 'mindset'])
  })

  it('every light item is free', () => expect(CATALOGUE_SEED.filter((i) => i.light && i.costAed !== 0)).toEqual([]))

  it('a cheaper venue far away does not use up the time held for the next Pillar', () => {
    const fitIn: FocusSignals['fitIn'] = (i, money, minutes) => {
      const venues = i.slug === 'swim' ? [{ cost: 40, minutes: 30, travel: 30 }, { cost: 60, minutes: 30, travel: 10 }] : [{ cost: i.costAed, minutes: i.durationMin, travel: 0 }]
      return venues.find((v) => v.cost <= money && timeOf(v) <= minutes) ?? null
    }
    const { items } = pickFocus(only('swim', 'waterfruit'), ['move', 'meal'], signals({ fitIn }))
    expect(items.map((p) => [p.item.slug, p.charge])).toEqual([
      ['swim', { cost: 60, minutes: 30, travel: 10 }], ['waterfruit', { cost: 0, minutes: 5, travel: 0 }],
    ])
  })

  it.each([[['meal', 'move'], 'meal'], [['move', 'meal'], 'move']] as [Pillar[], Pillar][])('%s at AED 150: the first one spends first', (focus, first) => {
    const { items } = pickFocus(catalogue, focus, signals({ minutes: 120, budgetAed: 150 }))
    expect(items.map((p) => p.pillar)).toEqual(focus)
    expect(items[0].pillar).toBe(first)
    expect(items[0].charge.cost).toBeGreaterThanOrEqual(140)
    expect(items[1].charge.cost).toBeLessThanOrEqual(10)
  })
})

describe('time held for a Pillar still to come leaves room for something rested', () => {
  const since = (...resting: string[]) => (i: CatalogueItem) => (resting.includes(i.slug) ? '2026-12-20' : null)
  const from = only('walk', 'legsup', 'waterfruit', 'toast')
  const plan = (over: Partial<FocusSignals>, items = from, focus: Pillar[] = ['move', 'meal']) => slugs(pickFocus(items, focus, signals({ minutes: 25, ...over })).items)

  it('the first card is shorter when it has to be', () => {
    expect(plan({ restingSince: since('waterfruit') })).toEqual(['legsup', 'toast'])
  })
  it('the first card stays when both fit anyway', () => {
    expect(plan({ minutes: 30, restingSince: since('waterfruit') })).toEqual(['walk', 'toast'])
  })
  it('what she lately passed over is not held for', () => {
    expect(plan({ passedOverRecently: (i) => i.slug === 'waterfruit' })).toEqual(['legsup', 'toast'])
  })
  it('with nothing rested, the shortest is held for as before', () => {
    expect(plan({ restingSince: since('waterfruit', 'toast') })).toEqual(['walk', 'waterfruit'])
  })
  it('the resting one is held for when a rested one would leave the first Pillar without a card', () => {
    expect(plan({ minutes: 15, restingSince: since('waterfruit') })).toEqual(['legsup', 'waterfruit'])
  })
  it('the resting one is held for when a rested one costs too much', () => {
    expect(plan({ minutes: 60, budgetAed: 60, restingSince: since('waterfruit') }, only('swim', 'waterfruit', 'juice'))).toEqual(['swim', 'waterfruit'])
  })
  it('the first Pillar does not repeat to spare a later one', () => {
    expect(plan({ minutes: 15, restingSince: since('waterfruit', 'journal') }, only('waterfruit', 'toast', 'journal', 'bodyscan'), ['meal', 'mindset'])).toEqual(['toast', 'journal'])
  })
  it('never costs a third Pillar its card', () => {
    expect(plan({ minutes: 20, restingSince: since('waterfruit') }, only('legsup', 'waterfruit', 'toast', 'journal'), ['move', 'meal', 'mindset'])).toEqual(['legsup', 'waterfruit', 'journal'])
  })

  it('never costs a Pillar the item it could share', () => {
    // A 20-minute walk can give way to a 20-minute stretch with a friend; a shorter first card and a longer Meal could not.
    expect(plan({ restingSince: since('waterfruit') }, only('walk', 'legsup', 'waterfruit', 'toast', 'stretchcall'), ['move', 'meal', 'meet_up']))
      .toEqual(['stretchcall', 'waterfruit'])
  })

  it('no Pillar loses its card to it, in every focus and energy when time is tight', () => {
    const shortest = ['waterfruit', 'journal', 'daylight', 'sleep', 'reachout', 'photomemory', 'stretch']
    const lost: string[] = []
    for (const [name, day] of Object.entries(DAYS)) for (const focus of TAP_ORDERS.filter((o) => o.length > 1))
      for (const energy of ENERGIES) for (const minutes of [15, 20, 25, 30, 60]) for (const budgetAed of [0, 100]) {
        const covered = (restingSince: FocusSignals['restingSince']) =>
          pickFocus(catalogue, focus, signals({ ...day, energy, minutes, budgetAed, restingSince })).items.flatMap((p) => p.item.pillars).length
        // With everything resting nothing rested is held for, so this is the plain hold.
        const plain = covered(() => '2026-12-20')
        if (covered(since(...shortest)) < plain || covered(() => null) < plain) lost.push(`${name}: ${focus} ${energy} ${minutes} min AED ${budgetAed}`)
      }
    expect(lost).toEqual([])
  })
})

describe('after a reach-out, when Meet has no light item left', () => {
  const out = ids(...REACH_OUTS)
  const covered = (focus: Pillar[], over: Partial<FocusSignals>) =>
    pickFocus(catalogue, focus, signals({ out, banned: out, ...over })).items.flatMap((p) => p.item.pillars).sort()

  it.each([
    [['move', 'meet_up'], 60, 200], [['meal', 'meet_up'], 60, 200], [['move', 'meet_up'], 20, 0], [['meet_up', 'move'], 30, 0],
  ] as [Pillar[], number, number][])('%s in %i minutes at AED %i covers both', (focus, minutes, budgetAed) => {
    expect(covered(focus, { minutes, budgetAed })).toEqual([...focus].sort())
  })

  it.each([['reach-outs out', []], ['and Listen together was yesterday', ['listentogether']]])('no Pillar of a pair is empty while both can be covered: %s', (_, yesterday) => {
    const banned = ids(...REACH_OUTS, ...yesterday)
    const missed: string[] = []
    for (const focus of TAP_ORDERS.filter((o) => o.length === 2)) for (const energy of ENERGIES)
      for (const minutes of [10, 20, 30, 60, 120]) for (const budgetAed of [0, 100, 200]) {
        const usable = catalogue.filter((i) => allowedFor(i, focus) && i.energyFit.includes(energy) && !(i.light ? out : banned).has(i.id))
        const own = (p: Pillar) => usable.filter((i) => i.pillars.length === 1 && i.pillars[0] === p)
        const separately = own(focus[0]).some((a) => own(focus[1]).some((b) => a.durationMin + b.durationMin <= minutes && a.costAed + b.costAed <= budgetAed))
        const together = usable.some((i) => i.pillars.length === 2 && i.durationMin <= minutes && i.costAed <= budgetAed)
        const { items } = pickFocus(catalogue, focus, signals({ energy, minutes, budgetAed, out, banned }))
        const at = `${focus} ${energy} ${minutes} min AED ${budgetAed}: ${slugs(items)}`
        if ((separately || together) && new Set(items.flatMap((p) => p.item.pillars)).size < 2) missed.push(at)
        if (separately && items.length < 2) missed.push(`${at} (separate cards fit)`)
      }
    expect(missed).toEqual([])
  })

  it('holds money as well as time for a Pillar whose only item costs', () => {
    const { items } = pickFocus(only('hotclass', 'swim', 'coffeefriend'), ['move', 'meet_up'], signals({ energy: 'high', minutes: 120, budgetAed: 150 }))
    expect(slugs(items)).toEqual(['swim', 'coffeefriend'])
  })
})

describe('a Pillar to come whose only item is at a place', () => {
  it('is held for at its nearest venue, not a cheaper one too far to leave room', () => {
    const fitIn: FocusSignals['fitIn'] = (i, money, minutes) => {
      const venues = i.slug === 'coffeefriend' ? [{ cost: 20, minutes: 45, travel: 40 }, { cost: 40, minutes: 45, travel: 10 }] : [{ cost: i.costAed, minutes: i.durationMin, travel: 0 }]
      return venues.find((v) => v.cost <= money && timeOf(v) <= minutes) ?? null
    }
    const { items } = pickFocus(only('soundbath', 'bodyscan', 'coffeefriend'), ['mindset', 'meet_up'], signals({ minutes: 90, budgetAed: 300, fitIn }))
    expect(slugs(items)).toEqual(['bodyscan', 'coffeefriend'])
  })
})

describe('activities that cover two Pillars', () => {
  it('are not used when each Pillar can have its own card', () => {
    const { items } = pickFocus(catalogue, ['meal', 'meet_up'], signals({ minutes: 120, budgetAed: 200 }))
    expect(items).toHaveLength(2)
    expect(slugs(items)).not.toContain('teafriend')
    expect(items.every((p) => p.item.pillars.length === 1)).toBe(true)
  })

  it('stand in when neither Pillar has a card of its own', () => {
    const { items } = pickFocus(only('teafriend', 'lunch', 'coffeefriend'), ['meal', 'meet_up'], signals({ minutes: 30 }))
    expect(items.map((p) => [p.item.slug, p.pillar])).toEqual([['teafriend', 'meal']])
  })

  it('keep the first-tapped Pillar from going without, as after a reach-out', () => {
    const out = ids(...REACH_OUTS)
    const { items } = pickFocus(catalogue, ['meet_up', 'move'], signals({ minutes: 25, budgetAed: 0, out, banned: out }))
    expect(items).toHaveLength(1)
    expect(items[0].item.pillars).toEqual(['move', 'meet_up'])
  })

  it('never replace a card that covers a Pillar they do not', () => {
    const { items } = pickFocus(only('teafriend', 'stretchcall'), ['meal', 'meet_up', 'move'], signals({ minutes: 30 }))
    expect(slugs(items)).toEqual(['teafriend'])
  })

  it('replace one card and leave the others, in tap order', () => {
    const { items } = pickFocus(only('walk', 'waterfruit', 'stretchcall'), ['meal', 'move', 'meet_up'], signals({ minutes: 25 }))
    expect(slugs(items)).toEqual(['waterfruit', 'stretchcall'])
  })

  it('leave time for a third Pillar', () => {
    const { items } = pickFocus(only('teafriend', 'lovedonesdinner', 'journal'), ['meal', 'meet_up', 'mindset'], signals({ minutes: 60 }))
    expect(slugs(items)).toEqual(['teafriend', 'journal'])
  })

  it('are offered for Meet picked alone, and filed there', () => {
    expect(allowedFor(bySlug('runclub'), ['meet_up'])).toBe(true)
    expect(allowedFor(bySlug('runclub'), ['move'])).toBe(false)
    expect(allowedFor(bySlug('runclub'), ['meet_up', 'meal'])).toBe(false)
    expect(filedUnder(bySlug('runclub'), ['meet_up'])).toBe('meet_up')
    const r = pickFocus(catalogue, ['meet_up'], signals({ suits: (i) => (i.slug === 'runclub' ? 5 : 0) }))
    expect(r.items.map((p) => [p.item.slug, p.pillar])).toEqual([['runclub', 'meet_up']])
  })
})

describe('one Pillar gives a pick and up to two others', () => {
  it('Meal in an hour: one pick and two more, all different, at least one free', () => {
    const r = pickFocus(catalogue, ['meal'], signals())
    expect(r.items).toHaveLength(1)
    expect(r.choices).toHaveLength(2)
    expect(new Set(slugs(all(r))).size).toBe(3)
    expect(all(r).some((p) => p.charge.cost === 0)).toBe(true)
  })

  it('a free one takes the last place when the best three all cost', () => {
    const r = pickFocus(only('bowl', 'brunch', 'juice', 'oats', 'mezze'), ['meal'], signals())
    expect(slugs(all(r))).toEqual(['brunch', 'bowl', 'mezze'])
  })

  it('no choices when two Pillars are picked', () => {
    expect(pickFocus(catalogue, ['move', 'meal'], signals()).choices).toEqual([])
  })

  it('Move in 5 minutes gives nothing; Meal in 5 gives a glass of water and fruit', () => {
    expect(pickFocus(catalogue, ['move'], signals({ minutes: 5 }))).toEqual({ items: [], choices: [] })
    expect(slugs(all(pickFocus(catalogue, ['meal'], signals({ minutes: 5 }))))).toEqual(['waterfruit'])
  })

  it('after two hard Move days at least one is gentle', () => {
    const at = { energy: 'high' as const, budgetAed: 500, suits: (i: CatalogueItem) => i.intensity }
    expect(all(pickFocus(catalogue, ['move'], signals(at))).some((p) => p.item.intensity === 1)).toBe(false)
    expect(all(pickFocus(catalogue, ['move'], signals({ ...at, hardMoveStreak: true }))).some((p) => p.item.intensity === 1)).toBe(true)
  })

  it('another joins only when it is rested and not lately passed over; the first repeats when nothing is fresh', () => {
    const from = only('bowl', 'oats', 'toast', 'glowbowl')
    const resting = (...gone: string[]) => ({ restingSince: (i: CatalogueItem) => (gone.includes(i.slug) ? '2026-12-20' : null) })
    const passed = (...gone: string[]) => ({ passedOverRecently: (i: CatalogueItem) => gone.includes(i.slug) })
    const picked = (over: Partial<FocusSignals>) => pickFocus(from, ['meal'], signals(over))
    const [first, second, third] = slugs(all(picked({})))
    const fourth = from.map((i) => i.slug).find((x) => ![first, second, third].includes(x))!
    expect(slugs(all(picked(resting(second))))).toEqual([first, third, fourth])
    expect(slugs(all(picked(passed(second))))).toEqual([first, third, fourth])
    expect(slugs(all(picked(resting(second, third, fourth))))).toEqual([first])
    expect(slugs(all(picked(passed(second, third, fourth))))).toEqual([first])
    const repeat = picked(resting(first, second, third, fourth))
    expect([repeat.items.length, repeat.choices]).toEqual([1, []])
  })

  it('the pick is the best fresh one, even a light one; two Pillars keep the usual order', () => {
    const from = only('juice', 'smoothiehome', 'waterfruit', 'stretch')
    const passed = { minutes: 30, passedOverRecently: (i: CatalogueItem) => i.slug === 'juice' }
    const r = pickFocus(from, ['meal'], signals(passed))
    expect(slugs(r.items)).toEqual(['smoothiehome'])
    expect(slugs(r.choices)).toEqual(['waterfruit'])
    expect(slugs(pickFocus(from, ['meal', 'move'], signals({ ...passed, minutes: 60 })).items)).toEqual(['juice', 'stretch'])
  })

  it('no pick or other is resting or passed over while something fresh fits', () => {
    const stale: string[] = []
    let repeats = 0
    // Each item is resting, passed over or fresh by its place in the Catalogue, in several mixes.
    for (const mix of [2, 3, 5, 7]) for (const only of ['resting', 'passed', 'both']) {
      const place = (i: CatalogueItem) => catalogue.findIndex((c) => c.id === i.id) % mix
      const resting = (i: CatalogueItem) => only !== 'passed' && place(i) === 0
      const passed = (i: CatalogueItem) => only !== 'resting' && place(i) === (only === 'both' ? 1 : 0)
      for (const pillar of ALL_PILLARS) for (const energy of ENERGIES) for (const minutes of MINUTES) for (const budgetAed of BUDGETS) {
        const s = signals({ energy, minutes, budgetAed, restingSince: (i) => (resting(i) ? '2026-12-20' : null), passedOverRecently: passed })
        const { items, choices } = pickFocus(catalogue, [pillar], s)
        const fits = catalogue.filter((i) => allowedFor(i, [pillar]) && i.energyFit.includes(energy) && s.fitIn(i, budgetAed, minutes))
        const fresh = (i: CatalogueItem) => !resting(i) && !passed(i)
        const at = `${mix} ${only} ${pillar} ${energy} ${minutes} min AED ${budgetAed}`
        if (fits.length > 0 !== items.length > 0 || choices.some((c) => !fresh(c.item))) stale.push(at)
        if (items.some((p) => !fresh(p.item))) {
          repeats++
          if (fits.some(fresh) || choices.length) stale.push(at)
        }
      }
    }
    expect(stale).toEqual([])
    expect(repeats).toBeGreaterThan(0)
  })

  it('no free or gentle one is brought in when it is a repeat', () => {
    const paid = only('bowl', 'brunch', 'juice', 'oats')
    for (const over of [{ restingSince: (i: CatalogueItem) => (i.slug === 'oats' ? '2026-12-20' : null) }, { passedOverRecently: (i: CatalogueItem) => i.slug === 'oats' }])
      expect(slugs(all(pickFocus(paid, ['meal'], signals(over))))).toEqual(['brunch', 'bowl', 'juice'])
    const hard = [...only('hotclass', 'strength', 'matpilates'), { ...bySlug('yoga'), energyFit: ENERGIES }]
    const r = pickFocus(hard, ['move'], signals({ energy: 'high', budgetAed: 500, hardMoveStreak: true, suits: (i) => i.intensity,
      restingSince: (i) => (i.intensity === 1 ? '2026-12-20' : null) }))
    expect(all(r).every((p) => p.item.intensity > 1)).toBe(true)
  })

  it('the gentle one does not push out the only free one', () => {
    const paidGentle = { ...bySlug('yoga'), energyFit: ENERGIES }
    const r = pickFocus([...only('hotclass', 'strength', 'matpilates'), paidGentle], ['move'],
      signals({ energy: 'high', hardMoveStreak: true, suits: (i) => i.intensity }))
    expect(slugs(all(r))).toEqual(['strength', 'yoga', 'matpilates'])
  })
})

describe('which comes first', () => {
  const order = (from: CatalogueItem[], over: Partial<FocusSignals> = {}) => slugs(all(pickFocus(from, ['move'], signals(over))))
  const lifting = (slug: string) => (i: CatalogueItem) => (i.slug === slug ? 3 : 0)

  it('rested before resting, then the one she saw longest ago', () => {
    const since: Record<string, string> = { swim: '2026-12-22', walk: '2026-12-19' }
    const restingSince = (i: CatalogueItem) => since[i.slug] ?? null
    expect(order(only('swim', 'walk', 'stretch'), { restingSince })).toEqual(['stretch'])
    expect(order(only('swim', 'walk'), { restingSince })).toEqual(['walk'])
  })
  it('fuller before light, whatever suits her', () => {
    expect(order(only('stretch', 'legsup'), { suits: lifting('stretch') })).toEqual(['legsup', 'stretch'])
  })
  it('passed over recently comes after, whatever suits her', () => {
    expect(order(only('swim', 'legsup'), { passedOverRecently: (i) => i.slug === 'swim', suits: lifting('swim') })).toEqual(['legsup'])
  })
  it('indoor first when hot, whatever suits her, and not otherwise', () => {
    expect(order(only('walk', 'legsup'), { hot: true, suits: lifting('walk') })).toEqual(['legsup', 'walk'])
    expect(order(only('walk', 'legsup'), { suits: lifting('walk') })).toEqual(['walk', 'legsup'])
  })
  it('then what suits her, then dearer, longer and slug', () => {
    expect(order(only('swim', 'legsup'), { suits: lifting('legsup') })).toEqual(['legsup', 'swim'])
    expect(order(only('yogahome', 'homestrength', 'swim'))).toEqual(['swim', 'homestrength', 'yogahome'])
    expect(order(only('legsup', 'walk'))).toEqual(['walk', 'legsup'])
  })
  it('a light item may follow yesterday, but nothing that is out comes back', () => {
    expect(order(only('stretch', 'legsup'), { banned: ids('stretch', 'legsup') })).toEqual(['stretch'])
    expect(order(only('stretch', 'legsup'), { out: ids('stretch'), banned: ids('stretch') })).toEqual(['legsup'])
  })
})

describe('focusNote', () => {
  const note = (focus: Pillar[], covered: Pillar[], minutes: number) => focusNote(catalogue, focus, covered, 'steady', minutes)

  it('names the four Pillars as she sees them', () => {
    expect(ALL_PILLARS.map((p) => FOCUS_PILLAR_NAME[p])).toEqual(['Move', 'Meal', 'Me Time', 'Meet'])
  })
  it('is null when every picked Pillar is covered', () => {
    expect(note(['move'], ['move'], 60)).toBeNull()
    expect(note(['meal', 'meet_up'], ['meet_up', 'meal'], 60)).toBeNull()
  })
  it('one Pillar, too little time', () => {
    expect(note(['move'], [], 5)).toBe('Move needs at least 10 minutes. Add a little time, or pick something else.')
  })
  it('one Pillar, otherwise empty', () => {
    expect(note(['meet_up'], [], 30)).toBe("Bestie couldn't find a Meet idea that fits. Try adding time, or pick something else.")
    expect(focusNote([], ['meet_up'], [], 'steady', 30)).toBe("Bestie couldn't find a Meet idea that fits. Try adding time, or pick something else.")
  })
  it('several picked, none covered', () => {
    expect(note(['move', 'meal'], [], 60)).toBe("Bestie couldn't find Move or Meal ideas that fit. Try adding time, or pick something else.")
    expect(note(['mindset', 'meal', 'move'], [], 60)).toBe("Bestie couldn't find Move, Meal or Me Time ideas that fit. Try adding time, or pick something else.")
  })
  it('some of several missing', () => {
    expect(note(['mindset', 'move', 'meal'], ['mindset', 'move'], 15)).toBe('Move and Me Time fill your 15 minutes. Save the rest for a longer day.')
    expect(note(['mindset', 'move'], ['mindset'], 15)).toBe('Me Time fills your 15 minutes. Save the rest for a longer day.')
  })
})
