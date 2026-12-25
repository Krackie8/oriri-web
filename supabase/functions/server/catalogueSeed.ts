/**
 * The Catalogue's first rows: the plan engine's built-in options (src/app/wellness/bestie/engine.ts,
 * keyed by the same slug) plus a free light Meet up. This file is the single source for the seed
 * migration; a test checks the migration's SQL is exactly `catalogueSeedSql()`.
 * Cost is the top of each option's price range, so a plan never runs over her budget.
 * Duration is the option's shortest time.
 */
export type Pillar = 'move' | 'meal' | 'mindset' | 'meet_up'
export type Energy = 'low' | 'steady' | 'high'
export type Goal = 'recharge' | 'focus' | 'glow' | 'connect' | 'unwind'

export interface SeedItem {
  slug: string
  title: string
  pillars: Pillar[]
  kind: string
  costAed: number
  durationMin: number
  energyFit: Energy[]
  goals: Goal[]
  outdoor: boolean
  light: boolean
  fallback: boolean
  /** Done at a place (a studio, spa or restaurant) rather than anywhere. Never true for a light version. */
  needsPlace: boolean
  intensity: 1 | 2 | 3
  timeNote: string | null
  endsOn: string | null
}

const ALL: Energy[] = ['low', 'steady', 'high']
const item = (
  slug: string, title: string, pillars: Pillar[], kind: string, costAed: number, durationMin: number,
  energyFit: Energy[], goals: Goal[], extra: Partial<Pick<SeedItem, 'outdoor' | 'light' | 'fallback' | 'needsPlace' | 'intensity' | 'timeNote' | 'endsOn'>> = {},
): SeedItem => ({ slug, title, pillars, kind, costAed, durationMin, energyFit, goals, outdoor: false, light: false, fallback: false,
  needsPlace: false, intensity: 1, timeNote: null, endsOn: null, ...extra })
const light = { light: true, fallback: true }

const RAW_SEED: SeedItem[] = [
  // Move
  item('matpilates', 'Mat Pilates flow', ['move'], 'workout', 0, 15, ['steady', 'high'], ['focus', 'glow']),
  item('runclub', 'Community run club', ['move', 'meet_up'], 'workout', 0, 45, ['steady', 'high'], ['connect', 'focus'], { outdoor: true }),
  item('hotclass', 'Hot workout class', ['move'], 'workout', 140, 45, ['high'], ['glow', 'focus']),
  item('reformer', 'Reformer Pilates', ['move'], 'workout', 200, 50, ['steady', 'high'], ['glow', 'focus']),
  item('strength', 'Strength class', ['move'], 'workout', 150, 45, ['steady', 'high'], ['focus', 'glow']),
  item('swim', 'Easy lap swim', ['move'], 'workout', 60, 30, ALL, ['recharge', 'focus', 'unwind']),
  item('stretch', 'Gentle stretch & breathwork', ['move'], 'gentle', 0, 10, ALL, ['unwind', 'recharge'], light),
  item('walk', 'Sunset walk', ['move'], 'gentle', 0, 20, ALL, ['unwind', 'recharge', 'connect'], { outdoor: true }),
  item('yoga', 'Yoga class', ['move'], 'gentle', 120, 60, ['low', 'steady'], ['unwind', 'glow', 'recharge', 'connect']),
  item('sauna', 'Sauna & cold plunge', ['move'], 'recovery', 160, 45, ALL, ['recharge', 'unwind', 'glow']),
  item('soundbath', 'Sound bath', ['move'], 'recovery', 180, 60, ALL, ['unwind', 'recharge']),
  item('massage', '60-minute massage', ['move'], 'recovery', 400, 60, ALL, ['recharge', 'unwind', 'glow']),
  item('spaday', 'Spa afternoon: hammam & massage', ['move'], 'recovery', 700, 150, ALL, ['recharge', 'unwind', 'glow']),
  item('friendwalk', 'Walk-and-talk with a friend', ['move', 'meet_up'], 'gentle', 0, 30, ALL, ['connect'], { outdoor: true }),
  // Meal
  item('fridge', '10-minute veggie omelette', ['meal'], 'meal', 0, 10, ALL, ['recharge', 'focus']),
  item('oats', 'Protein overnight oats', ['meal'], 'meal', 0, 10, ALL, ['focus', 'recharge']),
  item('glowbowl', 'Glow bowl: salmon, greens, avocado', ['meal'], 'meal', 0, 15, ALL, ['glow', 'recharge']),
  item('bowl', 'Healthy grain or poke bowl', ['meal'], 'meal', 75, 30, ALL, ['glow', 'focus', 'recharge']),
  item('brunch', 'Slow brunch', ['meal'], 'meal', 140, 60, ALL, ['connect', 'unwind', 'recharge']),
  item('lunch', 'Long, healthy lunch', ['meal'], 'meal', 220, 75, ALL, ['connect', 'unwind', 'glow']),
  item('smoothiehome', 'Iced matcha or berry smoothie', ['meal'], 'snack', 0, 10, ALL, ['glow', 'recharge', 'focus'], light),
  item('juice', 'Fresh juice or iced matcha', ['meal'], 'snack', 40, 15, ALL, ['glow', 'focus', 'recharge', 'connect']),
  // Mindset
  item('teafortwo', 'Tea for Two: pick an episode', ['mindset'], 'mindset', 0, 25, ALL, ['connect', 'unwind']),
  item('podcast', 'The Mel Robbins Podcast', ['mindset'], 'mindset', 0, 15, ['steady', 'high'], ['focus']),
  item('book', 'Atomic Habits, one chapter', ['mindset'], 'mindset', 0, 15, ['steady', 'high'], ['focus', 'glow']),
  item('sleep', 'Read: how to sleep deeper', ['mindset'], 'mindset', 0, 5, ['low', 'steady'], ['recharge', 'unwind']),
  item('journal', 'Five-minute journal', ['mindset'], 'mindset', 0, 5, ALL, ['unwind', 'glow', 'focus'], light),
  // Meet up
  item('stepsisters', 'Stepsisters community meetup', ['meet_up'], 'meetup', 0, 60, ALL, ['connect']),
  item('reachout', "Message a Stepsister you haven't seen", ['meet_up'], 'reach_out', 0, 5, ALL, ['connect'], light),
]

const NEEDS_PLACE = new Set('hotclass reformer strength swim yoga sauna soundbath massage spaday bowl brunch lunch juice'.split(' '))
const INTENSITY: Record<string, 2 | 3> = { hotclass: 3, strength: 3, runclub: 3, matpilates: 2, reformer: 2, swim: 2 }

/** The first seed with its activity fields: which items need a place, and how hard each one is. */
export const FIRST_SEED: SeedItem[] = RAW_SEED.map((i) => ({
  ...i, needsPlace: NEEDS_PLACE.has(i.slug), intensity: INTENSITY[i.slug] ?? 1,
}))

/**
 * Quick pick-me-ups (DEC-049): free, 5 to 10 minutes, any energy. Light but never a fallback, so a
 * full day (30 minutes or more) never picks them and its plans are unchanged; only a quick
 * pick-me-up reaches for them. Added by their own migration; a test checks it is `quickSeedSql()`.
 */
const quick = { light: true, fallback: false }
export const QUICK_SEED: SeedItem[] = [
  item('quickwalk', '10-minute walk around the block', ['move'], 'gentle', 0, 10, ALL, ['recharge', 'unwind', 'focus'], { outdoor: true, ...quick }),
  item('coffeebreak', 'Coffee or tea, sitting down, phone away', ['meal'], 'snack', 0, 10, ALL, ['unwind', 'recharge'], quick),
  item('waterfruit', 'A glass of water and a piece of fruit', ['meal'], 'snack', 0, 5, ALL, ['recharge', 'glow', 'focus'], quick),
  item('teafortwoclip', 'Ten minutes of a Tea for Two episode', ['mindset'], 'mindset', 0, 10, ALL, ['unwind', 'connect', 'recharge'], quick),
  item('daylight', 'Step outside for five minutes of daylight', ['mindset'], 'mindset', 0, 5, ALL, ['recharge', 'focus', 'unwind'], { outdoor: true, ...quick }),
  item('callfriend', 'Call or voice-note a friend', ['meet_up'], 'reach_out', 0, 10, ALL, ['connect', 'recharge', 'unwind'], quick),
]

/**
 * Sixteen free activities (DEC-067), so a free or low-energy day has more to turn over. Reviewed one by one;
 * their places, links and steps are HOME_ITEMS in src/app/wellness/bestie/engine.ts. Added by their own
 * migration; a test checks it is `freeSeedSql()`.
 */
const ACTIVE: Energy[] = ['steady', 'high']
const effort2 = (i: SeedItem): SeedItem => ({ ...i, intensity: 2 })
export const FREE_SEED: SeedItem[] = [
  item('legsup', 'Legs up, slow breaths', ['move'], 'gentle', 0, 10, ALL, ['unwind', 'recharge']),
  effort2(item('dance', 'Dance to three songs at home', ['move'], 'workout', 0, 10, ACTIVE, ['recharge', 'glow'])),
  item('yogahome', 'Slow yoga flow at home', ['move'], 'gentle', 0, 15, ALL, ['unwind', 'recharge', 'glow']),
  effort2(item('homestrength', 'Bodyweight strength at home', ['move'], 'workout', 0, 15, ACTIVE, ['focus', 'glow'])),
  item('lentilsoup', 'Warm red lentil soup', ['meal'], 'meal', 0, 25, ALL, ['unwind', 'recharge']),
  item('yoghurtbowl', 'Yoghurt bowl with fruit and seeds', ['meal'], 'meal', 0, 10, ALL, ['glow', 'focus']),
  item('mezze', 'Mezze plate: hummus, veg, warm bread', ['meal'], 'meal', 0, 20, ALL, ['connect', 'unwind', 'recharge']),
  item('toast', 'Something good on toast', ['meal'], 'meal', 0, 10, ALL, ['focus', 'recharge']),
  item('bodyscan', 'Guided body scan', ['mindset'], 'mindset', 0, 10, ALL, ['unwind', 'recharge']),
  item('letter', 'Write a short letter to yourself', ['mindset'], 'mindset', 0, 10, ALL, ['unwind', 'focus']),
  item('window', 'Ten minutes by a window, phone away', ['mindset'], 'mindset', 0, 10, ALL, ['unwind', 'recharge']),
  item('tidy', 'Clear one drawer or your bag', ['mindset'], 'mindset', 0, 10, ALL, ['focus', 'recharge']),
  item('photomemory', 'Send a friend a photo of a good memory', ['meet_up'], 'reach_out', 0, 5, ALL, ['connect', 'unwind'], quick),
  item('teafriend', 'Tea with a friend, at home or on a call', ['meal', 'meet_up'], 'snack', 0, 30, ALL, ['connect', 'unwind']),
  item('listentogether', 'Listen to a podcast with a friend, then talk', ['mindset', 'meet_up'], 'mindset', 0, 30, ALL, ['connect', 'unwind']),
  item('stretchcall', 'Stretch with a friend on a call', ['move', 'meet_up'], 'gentle', 0, 20, ALL, ['connect', 'recharge']),
]

/**
 * DEC-052: Bestie never suggests Stepsisters, a community not every Member is in. The meetup is retired
 * and the light reach-out names a friend. The seeds above stay as their migrations ran; the
 * friend-not-stepsister migration applies these to the live table, and a test keeps the two equal.
 */
export const RETIRED_SLUGS: readonly string[] = ['stepsisters']
export const RETITLED: Readonly<Record<string, string>> = { reachout: "Message a friend you haven't seen in a while" }

/**
 * The Catalogue bestie-10 planned from: the first seed, the quick pick-me-ups and the free sixteen, as DEC-052
 * left them. Frozen, so that engine's fingerprints keep meaning the same thing.
 */
export const CATALOGUE_SEED_10: SeedItem[] = [...FIRST_SEED, ...QUICK_SEED, ...FREE_SEED]
  .filter((i) => !RETIRED_SLUGS.includes(i.slug))
  .map((i) => (RETITLED[i.slug] ? { ...i, title: RETITLED[i.slug] } : i))

/**
 * Everyday Meets and free parks (spec 2026-12-24-catalogue-additions). Added by the focus Catalogue migration;
 * a test checks it contains `focusSeedSql()`. Goals are read only by the old rules.
 */
const atPlace = { needsPlace: true }
const inPark = { ...atPlace, outdoor: true }
export const FOCUS_SEED: SeedItem[] = [
  item('coffeefriend', 'Coffee with a friend', ['meet_up'], 'meetup', 40, 45, ALL, ['connect'], atPlace),
  item('colleaguelunch', 'Lunch with a colleague', ['meal', 'meet_up'], 'meal', 75, 45, ALL, ['connect'], atPlace),
  item('lovedonesdinner', 'Dinner with your loved ones, phones away', ['meal', 'meet_up'], 'meal', 0, 60, ALL, ['connect']),
  item('callfamily', 'Call someone in your family', ['meet_up'], 'reach_out', 0, 10, ALL, ['connect'], { light: true }),
  item('parkfriend', 'Walk in the park with a friend', ['move', 'meet_up'], 'gentle', 0, 30, ALL, ['connect'], inPark),
  item('parkwalk', 'Walk or jog in a park near you', ['move'], 'gentle', 0, 30, ALL, ['recharge', 'unwind'], inPark),
  item('outdoorgym', 'Outdoor gym session', ['move'], 'workout', 0, 30, ACTIVE, ['focus', 'glow'], { ...inPark, intensity: 2 }),
]

/**
 * Fourteen free ones for Move and Meet (spec 2026-12-25-catalogue-ideas-check): gentle Moves for a low-energy day, and Meets
 * that are only about being with someone. Added by the focus Catalogue migration; a test checks it contains `ideasSeedSql()`.
 */
export const SUNSET_SLUG = 'sunsetfriend'
export const IDEAS_SEED: SeedItem[] = [
  item('waterstroll', 'Slow stroll by the water', ['move'], 'gentle', 0, 20, ALL, ['unwind', 'recharge'], inPark),
  item('mallwalk', 'Easy walk around a mall', ['move'], 'gentle', 0, 20, ALL, ['recharge', 'unwind']),
  item('restyoga', 'Restorative yoga on the floor', ['move'], 'gentle', 0, 15, ALL, ['unwind', 'recharge']),
  item('taichi', 'Beginner tai chi', ['move'], 'gentle', 0, 10, ALL, ['unwind', 'focus']),
  item('indoorwalk', 'Walk indoors to a podcast', ['move'], 'gentle', 0, 10, ALL, ['recharge', 'focus']),
  item('bedstretch', 'Slow stretches in bed', ['move'], 'gentle', 0, 10, ALL, ['unwind', 'recharge']),
  item('deskstretch', 'Loosen up at your desk', ['move'], 'gentle', 0, 10, ALL, ['focus', 'recharge']),
  item('sunsetfriend', 'Catch the sunset with a friend', ['meet_up'], 'meetup', 0, 30, ALL, ['connect'], inPark),
  item('galleryfriend', 'Visit a gallery with a friend', ['meet_up'], 'meetup', 0, 45, ALL, ['connect'], atPlace),
  item('gamesfriend', 'Board games with a friend', ['meet_up'], 'meetup', 0, 45, ALL, ['connect']),
  item('sidebyside', 'Get things done side by side with a friend', ['meet_up'], 'meetup', 0, 45, ALL, ['connect']),
  item('swapfriend', 'Swap books or clothes with a friend', ['meet_up'], 'meetup', 0, 45, ALL, ['connect']),
  item('watchfriend', 'Watch an episode with a friend, at the same time', ['meet_up'], 'meetup', 0, 30, ALL, ['connect']),
  item('onlinegame', 'Play a quick online game with friends', ['meet_up'], 'meetup', 0, 20, ALL, ['connect']),
]

/** These are time for herself rather than exercise: the Pillar stored as mindset is shown as Me Time. */
export const ME_TIME_MOVES: readonly string[] = ['massage', 'sauna', 'soundbath', 'spaday']
/** Items whose Pillars changed with focus. A two-Pillar item now always counts for Meet. */
export const REPILLARED: Readonly<Record<string, Pillar[]>> = {
  ...Object.fromEntries(ME_TIME_MOVES.map((slug): [string, Pillar[]] => [slug, ['mindset']])),
  listentogether: ['meet_up'],
}

/** Every live Catalogue item the code seeds, as the focus Catalogue migration leaves it. */
export const CATALOGUE_SEED: SeedItem[] = [
  ...CATALOGUE_SEED_10.map((i) => (REPILLARED[i.slug] ? { ...i, pillars: REPILLARED[i.slug] } : i)),
  ...FOCUS_SEED,
  ...IDEAS_SEED,
]

const q = (s: string) => `'${s.replace(/'/g, "''")}'`
const arr = (xs: string[], type: string) => `${q(`{${xs.join(',')}}`)}::bestie.${type}[]`

const insertSql = (seed: SeedItem[]): string => {
  const rows = seed.map((i) =>
    `  (${[q(i.slug), q(i.title), arr(i.pillars, 'pillar'), q(i.kind), i.costAed, i.durationMin, arr(i.energyFit, 'energy'),
      arr(i.goals, 'goal'), i.outdoor, i.light, i.fallback].join(', ')})`)
  return `insert into bestie.catalogue_items
  (slug, title, pillars, kind, cost_aed, duration_min, energy_fit, goals, is_outdoor, is_light, is_fallback)
values
${rows.join(',\n')};
`
}

/** The insert the seed migration runs, generated from FIRST_SEED. */
export const catalogueSeedSql = (): string => insertSql(FIRST_SEED)

/** The insert the quick-items migration runs, generated from QUICK_SEED. */
export const quickSeedSql = (): string => insertSql(QUICK_SEED)

/** The insert the free-activities migration runs, generated from FREE_SEED, with the two that take more effort. */
export const freeSeedSql = (): string =>
  `${insertSql(FREE_SEED)}update bestie.catalogue_items set intensity = 2 where slug in (${FREE_SEED.filter((i) => i.intensity === 2).map((i) => q(i.slug)).join(', ')});
`

/** The insert the focus Catalogue migration runs, generated from FOCUS_SEED, with its places and efforts. */
export const focusSeedSql = (): string =>
  `${insertSql(FOCUS_SEED)}update bestie.catalogue_items set needs_place = true where slug in (${FOCUS_SEED.filter((i) => i.needsPlace).map((i) => q(i.slug)).join(', ')});
update bestie.catalogue_items set intensity = 2 where slug in (${FOCUS_SEED.filter((i) => i.intensity === 2).map((i) => q(i.slug)).join(', ')});
`

/** The insert the focus Catalogue migration runs for the fourteen, generated from IDEAS_SEED, with the ones done at a place. */
export const ideasSeedSql = (): string =>
  `${insertSql(IDEAS_SEED)}update bestie.catalogue_items set needs_place = true where slug in (${IDEAS_SEED.filter((i) => i.needsPlace).map((i) => q(i.slug)).join(', ')});
`

/**
 * The first-breath minute (Bestie game, step 1): a one-minute Mindset Suggestion offered once, on a Member's
 * first day. It is a Catalogue row so it rides the ordinary Suggestion and Completion path, but it is
 * not in QUICK_SEED or CATALOGUE_SEED (the seed counts stay), its minute counts toward neither a day's grade
 * nor her hours, and it earns no points. Added by the daily-game migration; a test checks it is `firstBreathSql()`.
 */
export const FIRST_BREATH_SLUG = 'firstbreath'
export const FIRST_BREATH_ITEM: SeedItem = item(
  FIRST_BREATH_SLUG, 'One minute with Bestie', ['mindset'], 'mindset', 0, 1, ALL, ['recharge', 'unwind', 'focus'], { light: true },
)

/** The insert the daily-game migration runs for the first-breath item. */
export const firstBreathSql = (): string => insertSql([FIRST_BREATH_ITEM])

/** The shape migration's updates: each first-seed item's activity fields, in seed order, then a drift guard. */
export function catalogueShapeSql(): string {
  const updates = FIRST_SEED.map((i) =>
    `update bestie.catalogue_items set needs_place = ${i.needsPlace}, intensity = ${i.intensity} where slug = ${q(i.slug)};
`).join('')
  const slugs = `array[${FIRST_SEED.map((i) => q(i.slug)).join(', ')}]`
  const needing = FIRST_SEED.filter((i) => i.needsPlace).length
  return `${updates}
-- Abort (and roll the whole migration back) if the table has drifted from the seed.
do $$
begin
  if (select count(*) from bestie.catalogue_items where slug = any(${slugs})) <> ${FIRST_SEED.length} then
    raise exception 'catalogue shape: expected ${FIRST_SEED.length} seed items, found a different number';
  end if;
  if (select count(*) from bestie.catalogue_items where needs_place) <> ${needing} then
    raise exception 'catalogue shape: expected ${needing} items needing a place, found a different number';
  end if;
end $$;
`
}
