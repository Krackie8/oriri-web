import { readFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { CATALOGUE_SEED, CATALOGUE_SEED_10, FOCUS_SEED, focusSeedSql, IDEAS_SEED, ideasSeedSql, FREE_SEED, freeSeedSql, ME_TIME_MOVES, QUICK_SEED, REPILLARED, RETIRED_SLUGS, RETITLED, catalogueSeedSql, catalogueShapeSql, quickSeedSql } from './catalogueSeed'
import { checkIn, createMemoryBestieStore, BESTIE_ENGINE_VERSION, LEGACY_ENGINE_VERSION, PILLARS, type Pillar } from './bestie'
import { AREA_CENTRES } from './areas'
import { allowedFor } from './focusPlan'
import { seed10Catalogue } from './testCatalogue'
import type { PlaceOffer } from './placesNearby'
import { HOME_ITEMS, OPTION_KEYS, OPTION_PILLARS } from '../../../src/app/wellness/bestie/engine'

const migration = () => {
  const f = readdirSync('supabase/migrations').find((n) => n.endsWith('_bestie_catalogue_seed.sql'))
  if (!f) throw new Error('no catalogue seed migration')
  return readFileSync(`supabase/migrations/${f}`, 'utf8').replace(/\r\n/g, '\n')
}

const shapeMigration = () => {
  const f = readdirSync('supabase/migrations').find((n) => n.endsWith('_bestie_catalogue_shape.sql'))
  if (!f) throw new Error('no catalogue shape migration')
  return readFileSync(`supabase/migrations/${f}`, 'utf8').replace(/\r\n/g, '\n')
}

describe('the Catalogue seed activity fields', () => {
  it("the shape migration sets exactly the seed's activity fields", () => {
    const body = shapeMigration().replace(/^(--[^\n]*\n)+/, '')
    expect(body).toBe(catalogueShapeSql())
  })

  it('13 items need a place, and no light version does', () => {
    const want = 'hotclass reformer strength swim yoga sauna soundbath massage spaday bowl brunch lunch juice'.split(' ').sort()
    expect(CATALOGUE_SEED_10.filter((i) => i.needsPlace).map((i) => i.slug).sort()).toEqual(want)
    expect(CATALOGUE_SEED.some((i) => i.light && i.needsPlace)).toBe(false)
  })

  it('intensity is 3 for hotclass, strength and runclub, 2 for matpilates, reformer, swim, dance and homestrength, else 1', () => {
    for (const i of CATALOGUE_SEED_10) {
      const want = ['hotclass', 'strength', 'runclub'].includes(i.slug) ? 3 : ['matpilates', 'reformer', 'swim', 'dance', 'homestrength'].includes(i.slug) ? 2 : 1
      expect([i.slug, i.intensity]).toEqual([i.slug, want])
      expect(i.timeNote).toBeNull()
      expect(i.endsOn).toBeNull()
    }
  })
})

describe('the Catalogue seed', () => {
  it('the migration inserts exactly the seed rows', () => {
    expect(migration()).toContain(catalogueSeedSql())
  })

  it('the quick-items migration inserts exactly the quick rows', () => {
    const f = readdirSync('supabase/migrations').find((n) => n.endsWith('_bestie_quick_items.sql'))
    if (!f) throw new Error('no quick items migration')
    expect(readFileSync(`supabase/migrations/${f}`, 'utf8').replace(/\r\n/g, '\n')).toContain(quickSeedSql())
  })

  it('the free-sixteen migration inserts exactly the sixteen, free and at home, and each has something to follow', () => {
    const f = readdirSync('supabase/migrations').find((n) => n.endsWith('_bestie_free_sixteen.sql'))
    if (!f) throw new Error('no free sixteen migration')
    expect(readFileSync(`supabase/migrations/${f}`, 'utf8').replace(/\r\n/g, '\n')).toContain(freeSeedSql())
    expect(FREE_SEED).toHaveLength(16)
    // The sixteen, the two Meets of the focus work that need no place, and the fourteen.
    expect(Object.keys(HOME_ITEMS).sort()).toEqual([...[...FREE_SEED, ...IDEAS_SEED].map((i) => i.slug), 'lovedonesdinner', 'callfamily'].sort())
    for (const i of FREE_SEED) {
      expect([i.slug, i.costAed, i.fallback, i.needsPlace, i.outdoor]).toEqual([i.slug, 0, false, false, false])
      const h = HOME_ITEMS[i.slug]
      expect((h.links?.length ?? 0) + (h.steps?.length ?? 0), i.slug).toBeGreaterThan(0)
    }
  })

  it('quick items are free, 10 minutes at most, any energy, light and never a fallback', () => {
    expect(QUICK_SEED).toHaveLength(6)
    for (const i of QUICK_SEED) {
      expect([i.slug, i.costAed, i.light, i.fallback, i.needsPlace, i.energyFit.length]).toEqual([i.slug, 0, true, false, false, 3])
      expect(i.durationMin, i.slug).toBeLessThanOrEqual(10)
    }
  })

  it("keys every seeded option by the engine's slug, plus the quick items and the free sixteen", () => {
    const slugs = CATALOGUE_SEED_10.map((i) => i.slug)
    expect(new Set(slugs).size).toBe(slugs.length)
    expect(slugs.filter((s) => !OPTION_KEYS.includes(s))).toEqual([...QUICK_SEED, ...FREE_SEED].map((i) => i.slug).filter((s) => s !== 'teafriend'))
    // Treats are not a Pillar: left out, except the walk-and-talk.
    const live = CATALOGUE_SEED.map((i) => i.slug)
    expect(OPTION_KEYS.filter((k) => !live.includes(k)).sort()).toEqual(['bookshop', 'manipedi'])
  })

  it("a visitor's option covers the Pillars its Catalogue item does", () => {
    const both = CATALOGUE_SEED.filter((i) => OPTION_KEYS.includes(i.slug))
    expect(both.length).toBeGreaterThan(20)
    for (const i of both) expect(OPTION_PILLARS[i.slug], i.slug).toEqual(i.pillars)
  })

  it('every Pillar has a free light fallback for every energy', () => {
    for (const p of PILLARS) {
      const f = CATALOGUE_SEED.filter((i) => i.light && i.fallback && i.pillars.length === 1 && i.pillars[0] === p)
      expect(f.length, p).toBeGreaterThan(0)
      expect(f.every((i) => i.costAed === 0 && i.energyFit.length === 3), p).toBe(true)
    }
  })
})

describe('focus, Me Time and Meet (bestie-11 Catalogue)', () => {
  const sql = () => readFileSync('supabase/migrations/20261224000200_bestie_focus_catalogue.sql', 'utf8').replace(/\r\n/g, '\n')
  const bySlug = (slug: string) => CATALOGUE_SEED.find((i) => i.slug === slug)!

  it('the Catalogue migration inserts exactly the seven new items', () => {
    expect(sql()).toContain(focusSeedSql())
  })

  it('the seven new items are as approved', () => {
    expect(FOCUS_SEED.map((i) => [i.slug, i.pillars.join('+'), i.kind, i.costAed, i.durationMin, i.needsPlace, i.outdoor, i.light, i.fallback, i.intensity, i.energyFit.join('+'), i.goals.join('+')])).toEqual([
      ['coffeefriend', 'meet_up', 'meetup', 40, 45, true, false, false, false, 1, 'low+steady+high', 'connect'],
      ['colleaguelunch', 'meal+meet_up', 'meal', 75, 45, true, false, false, false, 1, 'low+steady+high', 'connect'],
      ['lovedonesdinner', 'meal+meet_up', 'meal', 0, 60, false, false, false, false, 1, 'low+steady+high', 'connect'],
      ['callfamily', 'meet_up', 'reach_out', 0, 10, false, false, true, false, 1, 'low+steady+high', 'connect'],
      ['parkfriend', 'move+meet_up', 'gentle', 0, 30, true, true, false, false, 1, 'low+steady+high', 'connect'],
      ['parkwalk', 'move', 'gentle', 0, 30, true, true, false, false, 1, 'low+steady+high', 'recharge+unwind'],
      ['outdoorgym', 'move', 'workout', 0, 30, true, true, false, false, 2, 'steady+high', 'focus+glow'],
    ])
    for (const i of FOCUS_SEED) expect(CATALOGUE_SEED).toContainEqual(i)
  })

  it('the Catalogue migration inserts exactly the fourteen free Moves and Meets, and the rollback retires each', () => {
    expect(sql()).toContain(ideasSeedSql())
    const undo = readFileSync('docs/rollback/2026-12-24-focus-catalogue.sql', 'utf8')
    for (const i of IDEAS_SEED) expect(undo, i.slug).toContain(`'${i.slug}'`)
  })

  it('the fourteen: seven Moves and seven Meets, free, for any energy, one Pillar each, 10 minutes or more, with something to follow', () => {
    expect(IDEAS_SEED.map((i) => [i.slug, i.pillars.join('+'), i.durationMin])).toEqual([
      ['waterstroll', 'move', 20],
      ['mallwalk', 'move', 20],
      ['restyoga', 'move', 15],
      ['taichi', 'move', 10],
      ['indoorwalk', 'move', 10],
      ['bedstretch', 'move', 10],
      ['deskstretch', 'move', 10],
      ['sunsetfriend', 'meet_up', 30],
      ['galleryfriend', 'meet_up', 45],
      ['gamesfriend', 'meet_up', 45],
      ['sidebyside', 'meet_up', 45],
      ['swapfriend', 'meet_up', 45],
      ['watchfriend', 'meet_up', 30],
      ['onlinegame', 'meet_up', 20],
    ])
    expect(IDEAS_SEED.filter((i) => i.needsPlace).map((i) => i.slug)).toEqual(['waterstroll', 'sunsetfriend', 'galleryfriend'])
    for (const i of IDEAS_SEED) {
      expect([i.slug, i.costAed, i.energyFit.length, i.light, i.fallback, i.intensity]).toEqual([i.slug, 0, 3, false, false, 1])
      const h = HOME_ITEMS[i.slug]
      expect((h.links?.length ?? 0) + (h.steps?.length ?? 0), i.slug).toBeGreaterThan(0)
      expect(JSON.stringify([i.title, h]), i.slug).not.toMatch(/AED|\bRen\b|points|relieve|heal|cure|pain/i)
    }
  })

  it('a low-energy, free day has 13 Moves of its own, and Meet has 13 that are not also a Move or a Meal', () => {
    const own = (p: Pillar) => CATALOGUE_SEED.filter((i) => i.pillars.join() === p)
    expect(own('move').filter((i) => i.costAed === 0 && i.energyFit.includes('low'))).toHaveLength(13)
    expect(own('meet_up')).toHaveLength(13)
  })

  it('massage, sauna, sound bath and spa day are Me Time, and listening together is Meet', () => {
    expect(ME_TIME_MOVES).toEqual(['massage', 'sauna', 'soundbath', 'spaday'])
    for (const slug of ME_TIME_MOVES) expect([slug, bySlug(slug).pillars]).toEqual([slug, ['mindset']])
    expect(bySlug('listentogether').pillars).toEqual(['meet_up'])
    expect(Object.keys(REPILLARED).sort()).toEqual([...ME_TIME_MOVES, 'listentogether'].sort())
  })

  it('the Catalogue migration moves exactly the repillared items', () => {
    expect(sql()).toContain(`set pillars = '{mindset}'::bestie.pillar[], updated_at = now() where slug in (${ME_TIME_MOVES.map((s) => `'${s}'`).join(', ')});`)
    expect(sql()).toContain(`set pillars = '{meet_up}'::bestie.pillar[], updated_at = now() where slug = 'listentogether';`)
  })

  it("the Catalogue migration rewrites Ren's Meet line, and the rollback restores it", () => {
    const [was, now] = ['join a Meet up', 'plan a coffee together'].map((x) => `$l$Connection counts. Message a friend, or ${x}. ✨$l$`)
    expect(sql()).toContain(`set body = ${now}\n    where body = ${was};`)
    const undo = readFileSync('docs/rollback/2026-12-24-focus-catalogue.sql', 'utf8').replace(/\r\n/g, '\n')
    expect(undo).toContain(`set body = ${was}\n  where body = ${now};`)
  })

  it('every two-Pillar item counts for Meet', () => {
    expect(CATALOGUE_SEED.filter((i) => i.pillars.length === 2 && !i.pillars.includes('meet_up')).map((i) => i.slug)).toEqual([])
  })
})

/** The plan for every energy x time x budget x goal, hashed. A change here means the rules changed. */
const FINGERPRINTS: Record<string, string> = {
  'bestie-1': '609acfbfb55bd3e4',
  'bestie-2': 'e9bb10937b625553', // #71: weighting, no repeats, new for you
  'bestie-3': 'efee7833df06610d', // #74: why lines name the NOAA sunset for the day, not a month table
  // Why-text changed to hide prices (DEC-026, 2026-11-28); picks unchanged.
  'bestie-4': 'a1b3a3ab753514fb', // #102: learning needs the Consent; a fresh Member has no history, so her plans are unchanged
  'bestie-5': 'c7fb589eee2a5e50', // DEC-051: a Pillar only when something fits her; her goal ranks first; no Connect-only gate
  'bestie-6': '9ce264352097a22e', // DEC-052: the Stepsisters meetup is retired; the reach-out names a friend
  'bestie-7': '9ce264352097a22e', // DEC-054: rest; a fresh Member has nothing resting, so her plans are unchanged
  'bestie-8': 'a35764312425e222', // longer rest, one suitability score, quick items instead of repeats, why lines that vary, the free sixteen
  'bestie-9': 'a35764312425e222', // DEC-068: what she loved or said is not for her; a fresh Member has said nothing, so her plans are unchanged
  // Venues near her fit place activities with real numbers; this grid's store has no venues, so her plans are unchanged.
  'bestie-10': 'a35764312425e222',
}

/** The same grid with venues near Deira and Dubai Marina: what places change, and the shortlists cut. */
const PLACES_FINGERPRINTS: Record<string, string> = {
  'bestie-10': 'ef2dd5d5a02c075a', // a place item fits at the cheapest venue that fits (review fix, before release)
}

/** Plans for the Pillars she picks, over the whole Catalogue, with venues near her. */
const FOCUS_FINGERPRINTS: Record<string, string> = {
  // Not released yet, so the hash is replaced: the grid now also has a Member with resting and passed-over items, and one
  // Pillar's pick is the best fresh item. For a fresh Member nothing changed.
  // Moved again on 2026-12-25 by the owner's new wording: the why lines and notes are part of the hash. Picks unchanged.
  // And on 2026-12-25 by the fourteen free Moves and Meets: without them the hash is still d11270747d56b4cd.
  'bestie-11': 'ff28c044761734b3',
  'bestie-12': 'ff28c044761734b3', // own activities: a Member who has added none gets the same plans
}

/**
 * Four venues for each place activity, around each of the two centres: two close, one further, one past 5 km. Prices
 * around the catalogue's; the price was checked 10 days before the Check-in. Every third has its own minutes.
 */
function placesGrid(now: Date, seed = CATALOGUE_SEED_10): PlaceOffer[] {
  const checked = new Date(now.getTime() - 10 * 86_400_000).toISOString()
  const offers: PlaceOffer[] = []
  for (const area of ['Deira', 'Dubai Marina'] as const) {
    const c = AREA_CENTRES[area]
    seed.filter((i) => i.needsPlace).forEach((item, n) => {
      ;[0.004, 0.011, 0.025, 0.06].forEach((dLat, k) => {
        const id = `${area[0]}-${item.slug}-${k}`
        offers.push({
          placeId: id, catalogueItemId: `cat-${item.slug}`, name: `${item.slug} ${area} ${k}`, area, lat: c.lat + dLat, lng: c.lng,
          googlePlaceId: k % 2 ? null : `g-${id}`, priceMaxAed: Math.round(item.costAed * [1.1, 0.8, 0.6, 0.5][k]),
          durationMin: (n + k) % 3 === 0 ? item.durationMin - 10 : null, priceCheckedAt: checked,
        })
      })
    })
  }
  return offers
}

/** Two days ago she was shown one item in three, which rests, and left another unticked, which is passed over. */
async function seenBefore(store: ReturnType<typeof createMemoryBestieStore>, now: Date) {
  const then = new Date(now.getTime() - 2 * 86_400_000).toISOString()
  await store.recordPlan({
    memberId: 'm', planDate: then.slice(0, 10), at: then,
    checkIn: { energy: 'steady', time_min: 60, budget_aed: 0, goal: null, focus: null, city: 'dubai', area: 'Deira' },
    suggestions: CATALOGUE_SEED.flatMap((i, n) => (n % 3 === 2 ? [] : [{
      catalogue_item_id: `cat-${i.slug}`, pillar: i.pillars[0], is_light: i.light, is_new_for_you: false, reason: 'r', engine_version: 'x',
      ...(n % 3 === 0 ? { choice_rank: 1 } : { choice_rank: 2, outcome: 'not_picked' as const }),
    }])),
  })
}

describe('the engine version', () => {
  it('without focus, the fitting never changes', async () => {
    const lines: string[] = []
    for (const now of [new Date('2026-11-16T05:00:00Z'), new Date('2026-07-10T05:00:00Z')])
      for (const energy of ['low', 'steady', 'high'])
        for (const minutes of [30, 60, 120, 240])
          for (const budgetAed of [0, 100, 250, 500])
            for (const goal of [null, 'recharge', 'focus', 'glow', 'connect', 'unwind']) {
              const store = createMemoryBestieStore({ catalogue: seed10Catalogue(), members: [{ id: 'm', home_area: 'Deira' }] })
              const r = await checkIn(store, { id: 'm' }, { energy, minutes, budgetAed, goal }, now)
              if (r.outcome !== 'planned') throw new Error('no plan')
              lines.push(r.plan.suggestions.map((s) => `${s.slug}:${s.why}`).join('|'))
            }
    const hash = createHash('sha256').update(lines.join('\n')).digest('hex').slice(0, 16)
    expect(hash, `the bestie-10 rules changed: fix the code, never the hash`).toBe(FINGERPRINTS[LEGACY_ENGINE_VERSION])
  })

  it('without focus, the places rules never change, and every plan still fits her budget and time', async () => {
    const lines: string[] = []
    let nearby = 0
    for (const now of [new Date('2026-11-16T05:00:00Z'), new Date('2026-07-10T05:00:00Z')]) {
      const offers = placesGrid(now)
      const placeCards = new Map(offers.map((o) => [o.placeId, { name: o.name, area: o.area, lat: o.lat, lng: o.lng, googlePlaceId: o.googlePlaceId }]))
      for (const area of ['Deira', 'Dubai Marina'])
        for (const energy of ['low', 'steady', 'high'])
          for (const minutes of [30, 60, 120, 240])
            for (const budgetAed of [0, 100, 250, 500])
              for (const goal of [null, 'recharge', 'focus', 'glow', 'connect', 'unwind']) {
                const store = createMemoryBestieStore({ catalogue: seed10Catalogue(), members: [{ id: 'm', home_area: area }], offers, placeCards })
                const r = await checkIn(store, { id: 'm' }, { energy, minutes, budgetAed, goal }, now)
                if (r.outcome !== 'planned') throw new Error('no plan')
                const label = `${area}/${energy}/${minutes}/${budgetAed}/${goal}`
                expect(r.plan.suggestions.reduce((t, s) => t + s.costAed, 0), label).toBeLessThanOrEqual(budgetAed)
                expect(r.plan.suggestions.reduce((t, s) => t + s.minutes + s.travelMin, 0), label).toBeLessThanOrEqual(minutes)
                for (const s of r.plan.suggestions) {
                  if (s.placeScope === 'nearby') { nearby++; expect(s.places.length, label).toBeGreaterThanOrEqual(1); expect(s.places.length).toBeLessThanOrEqual(3) }
                }
                const shown = store.suggestions.map((s) => `${s.catalogue_item_id}:${s.place_scope}:${s.cost_aed}:${s.activity_min}:${s.travel_min}:${(s.places_shown ?? []).join(',')}`)
                lines.push(`${r.plan.suggestions.map((s) => `${s.slug}:${s.why}`).join('|')}#${shown.join('|')}`)
              }
    }
    expect(nearby).toBeGreaterThan(100)
    const hash = createHash('sha256').update(lines.join('\n')).digest('hex').slice(0, 16)
    expect(hash, `the bestie-10 places rules changed: fix the code, never the hash`).toBe(PLACES_FINGERPRINTS[LEGACY_ENGINE_VERSION])
  })

  it('changes whenever the focus rules change, and every plan and choice is hers, within her budget and time', async () => {
    const sets = PILLARS.reduce<Pillar[][]>((all, p) => [...all, ...all.map((s) => [...s, p])], [[]]).filter((s) => s.length > 0)
    const taps = [...sets, ...sets.filter((s) => s.length > 1).map((s) => [...s].reverse())]
    expect(sets).toHaveLength(15)
    const lines: string[] = []
    const wrong: string[] = []
    for (const now of [new Date('2026-11-16T05:00:00Z'), new Date('2026-07-10T05:00:00Z')]) {
      const offers = placesGrid(now, CATALOGUE_SEED)
      for (const seen of [false, true]) for (const focus of taps)
        for (const energy of ['low', 'steady', 'high'])
          for (const minutes of [5, 15, 60, 120])
            for (const budgetAed of [0, 100, 500]) {
              const store = createMemoryBestieStore({ members: [{ id: 'm', home_area: 'Deira' }], offers })
              if (seen) await seenBefore(store, now)
              const before = store.suggestions.length
              const r = await checkIn(store, { id: 'm' }, { energy, minutes, budgetAed, focus }, now)
              if (r.outcome !== 'planned') throw new Error('no plan')
              const { suggestions, choices, note } = r.plan
              for (const together of [suggestions, ...choices.map((c) => [c])]) {
                if (together.reduce((t, s) => t + s.costAed, 0) > budgetAed || together.reduce((t, s) => t + s.minutes + s.travelMin, 0) > minutes
                  || together.some((s) => !focus.includes(s.pillar) || !allowedFor({ pillars: s.pillars } as Parameters<typeof allowedFor>[0], focus))) wrong.push(`${focus} ${energy} ${minutes} ${budgetAed}`)
              }
              if ((note === null) !== focus.every((p) => suggestions.some((s) => s.pillars.includes(p)))) wrong.push(`note: ${focus} ${energy} ${minutes} ${budgetAed}`)
              const shown = store.suggestions.slice(before).map((s) => `${s.catalogue_item_id}:${s.pillar}:${s.choice_rank}:${s.outcome}:${s.reason}:${s.cost_aed}:${s.activity_min}:${s.travel_min}:${(s.places_shown ?? []).join(',')}`)
              lines.push(`${shown.join('|')}#${note}`)
            }
    }
    expect(wrong).toEqual([])
    const hash = createHash('sha256').update(lines.join('\n')).digest('hex').slice(0, 16)
    expect(hash, `focus rules changed: bump BESTIE_ENGINE_VERSION and add its fingerprint`).toBe(FOCUS_FINGERPRINTS[BESTIE_ENGINE_VERSION])
  }, 20_000)
})

describe('DEC-052: friend, not Stepsister', () => {
  const sql = readFileSync('supabase/migrations/20261208000100_bestie_friend_not_stepsister.sql', 'utf8')
  it('the migration retires and retitles exactly what the code does', () => {
    for (const slug of RETIRED_SLUGS) expect(sql).toContain(`where slug = '${slug}' and retired_at is null`)
    for (const [slug, title] of Object.entries(RETITLED)) {
      expect(sql).toContain(`set title = $t$${title}$t$`)
      expect(sql).toContain(`where slug = '${slug}' and title =`)
    }
    expect(sql.match(/where slug = '/g)).toHaveLength(RETIRED_SLUGS.length + Object.keys(RETITLED).length)
  })
  it('no live Catalogue title names a Stepsister', () => {
    expect(CATALOGUE_SEED.filter((i) => /stepsister/i.test(i.title)).map((i) => i.slug)).toEqual([])
  })
})
