/**
 * Picking a day for the Pillars she chose at Check-in (bestie-11). Pure: `bestie.ts` works out the signals
 * and stores what comes back. One Pillar gives her a pick and up to two others, which she may all do; two or more give one card
 * each, in the order she tapped them. Rules: docs/superpowers/specs/2026-12-24-focus-and-status-design.md.
 */
import type { CatalogueItem, HistoryRow } from './bestie.ts'
import type { Energy, Pillar } from './catalogueSeed.ts'

/** What an item takes from her day: its cost, its own minutes, and travel there and back. */
export interface Charge { cost: number; minutes: number; travel: number }

export interface FocusSignals {
  energy: Energy
  minutes: number
  budgetAed: number
  hot: boolean
  /** How well an item suits her today, without the goal lift. */
  suits(i: CatalogueItem): number
  /** The last day she saw a resting item, or null when it is rested. */
  restingSince(i: CatalogueItem): string | null
  passedOverRecently(i: CatalogueItem): boolean
  /** Not today at all, light or not. */
  out: Set<string>
  /** Not today, except as a light item. */
  banned: Set<string>
  /** She completed a Move item of intensity 2 or 3 on each of the last two days. */
  hardMoveStreak: boolean
  /** What an item would take from `money` and `minutes`, or null when it does not fit. */
  fitIn(i: CatalogueItem, money: number, minutes: number): Charge | null
}

interface Pick { item: CatalogueItem; charge: Charge }

/** The Pillars as she sees them, in the order they are always shown. */
export const FOCUS_PILLAR_NAME: Record<Pillar, string> = { move: 'Move', meal: 'Meal', mindset: 'Me Time', meet_up: 'Meet' }
const SHOWN_ORDER = Object.keys(FOCUS_PILLAR_NAME) as Pillar[]
const MOST = 3

/** Only what she picked. Meet picked alone also takes what covers Meet and another Pillar. */
export const allowedFor = (i: CatalogueItem, focus: Pillar[]): boolean =>
  i.pillars.every((p) => focus.includes(p)) || (focus.length === 1 && focus[0] === 'meet_up' && i.pillars.includes('meet_up'))

/** The Pillar an item's card sits under: the first of its Pillars that she picked. */
export const filedUnder = (i: CatalogueItem, focus: Pillar[]): Pillar => i.pillars.find((p) => focus.includes(p)) ?? i.pillars[0]

const timeOf = (c: Charge) => c.minutes + c.travel

const better = (s: FocusSignals) => (a: CatalogueItem, b: CatalogueItem): number => {
  const restA = s.restingSince(a) ?? '', restB = s.restingSince(b) ?? '' // rested sorts before any date
  if (restA !== restB) return restA < restB ? -1 : 1
  return Number(a.light) - Number(b.light)
    || Number(s.passedOverRecently(a)) - Number(s.passedOverRecently(b))
    || (s.hot ? Number(a.outdoor) - Number(b.outdoor) : 0)
    || s.suits(b) - s.suits(a)
    || b.costAed - a.costAed
    || b.durationMin - a.durationMin
    || (a.slug < b.slug ? -1 : 1)
}

/** Rested, and not lately passed over. */
const isFresh = (i: CatalogueItem, s: FocusSignals) => s.restingSince(i) === null && !s.passedOverRecently(i)
const free = (p: Pick) => p.charge.cost === 0
const gentle = (p: Pick) => p.item.intensity === 1

/**
 * One Pillar: the best three that are rested and not lately passed over, with a free one when the rest cost something
 * and, after two hard Move days, a gentle one. When nothing fresh fits, the best of the others alone: a repeat.
 */
function pickOne(ranked: CatalogueItem[], s: FocusSignals): Pick[] {
  const fitting = ranked.flatMap((item) => {
    const charge = s.fitIn(item, s.budgetAed, s.minutes)
    return charge ? [{ item, charge }] : []
  })
  const fresh = fitting.filter((p) => isFresh(p.item, s))
  if (!fresh.length) return fitting.slice(0, 1)
  const top = fresh.slice(0, MOST)
  if (!top.some(free)) {
    const pick = fresh.find(free)
    if (pick) top[top.length - 1] = pick
  }
  if (s.hardMoveStreak && !top.some(gentle)) {
    const pick = fresh.find(gentle)
    const last = top.length - 1
    const onlyFreeIsLast = top.filter(free).length === 1 && free(top[last])
    // One not in `top` yet means `top` is full, so this never touches the pick.
    if (pick) top[onlyFreeIsLast ? last - 1 : last] = pick
  }
  return top
}

/** Whether `next` may lead instead of `old`, beside these others, with a free one and a gentle one still among them as `pickOne` left them. */
export const keepsPromises = (next: Pick, old: Pick, choices: Pick[], hardMoveStreak: boolean): boolean =>
  (!free(old) || free(next) || choices.some(free)) && (!hardMoveStreak || !gentle(old) || gentle(next) || choices.some(gentle))

/** The other recommendations she did not tick since `since` (a date). Bestie's pick rests instead. */
export const passedOverSince = (rows: HistoryRow[], since: string): Set<string> =>
  new Set(rows.filter((r) => r.outcome === 'not_picked' && r.choice_rank !== null && r.plan_date >= since).map((r) => r.catalogue_item_id))

/** Whether she completed one of the `hard` items on every one of `days`. It counts days, like rest, so it needs no Consent. */
export const hardMoveOnEach = (rows: HistoryRow[], days: string[], hard: Set<string>): boolean =>
  days.every((d) => rows.some((r) => r.plan_date === d && r.outcome === 'completed' && hard.has(r.catalogue_item_id)))

/**
 * Two or more Pillars: a card for each, in tap order. An item that covers two is taken only for a Pillar with
 * nothing of its own that fits: when the other is still open, or in place of the other's card. With `spareRested`,
 * more is held back for the Pillars still to come, so that each can have something rested.
 */
function cover(ranked: CatalogueItem[], focus: Pillar[], s: FocusSignals, spareRested: boolean): Pick[] {
  let picked: Pick[] = []
  const open = new Set(focus)
  const own = (p: Pillar) => ranked.filter((i) => i.pillars.length === 1 && i.pillars[0] === p)
  const shared = (p: Pillar) => ranked.filter((i) => i.pillars.length > 1 && i.pillars.includes(p))
  /** The cards an item would stand in for: those it shares a Pillar with. */
  const replaced = (i: CatalogueItem) => picked.filter((c) => c.item.pillars.some((p) => i.pillars.includes(p)))
  /** What is left of her money and minutes, without the cards in `but`. */
  const left = (but: Pick[] = []) => picked.filter((c) => !but.includes(c))
    .reduce((l, c) => ({ money: l.money - c.charge.cost, time: l.time - timeOf(c.charge) }), { money: s.budgetAed, time: s.minutes })

  const rested = (i: CatalogueItem) => isFresh(i, s)
  /** The least that one of `items` would take of what is left: the shortest, then the cheapest. */
  const shortest = (items: CatalogueItem[]): Charge | undefined => {
    const { money, time } = left()
    const quickest = (i: CatalogueItem): Charge | null => {
      // `fitIn` gives the cheapest venue that fits, so ask for less time until none does.
      let best = s.fitIn(i, money, time)
      for (let c = best; c; c = s.fitIn(i, money, timeOf(c) - 1)) best = c
      return best
    }
    return items.map(quickest).filter((c) => c !== null).sort((a, b) => timeOf(a) - timeOf(b) || a.cost - b.cost)[0]
  }
  /** What to hold back for a Pillar still to come: its shortest light item, or its shortest of any kind when no light one is usable. */
  const holdFor = (p: Pillar) => shortest(own(p).filter((i) => i.light)) ?? shortest(own(p))

  /** Takes the best of `options` that fits, or returns false when none does. */
  const take = (options: CatalogueItem[], toCome: Pillar[]): boolean => {
    const holds = new Map<Pillar, Charge>()
    const fits = (i: CatalogueItem, held: Map<Pillar, Charge>) => {
      let { money, time } = left(replaced(i))
      for (const [p, c] of held) {
        if (i.pillars.includes(p)) continue // it covers that Pillar itself
        money -= c.cost
        time -= timeOf(c)
      }
      return s.fitIn(i, money, time)
    }
    // In tap order, each hold is kept only if something here still fits beside it and the holds before it. So a
    // Pillar tapped earlier is held for first, though a shorter hold tapped later may stay where a longer one could not.
    for (const p of toCome) {
      const hold = holdFor(p)
      if (hold && options.some((i) => fits(i, new Map([...holds, [p, hold]])))) holds.set(p, hold)
    }
    // Then, in tap order, hold for something rested instead, or she would get the same shortest item day after day. Only
    // when every other hold stays and this Pillar keeps a card, a rested one if it can have one.
    const restedOptions = options.filter(rested)
    const mustFit = restedOptions.some((i) => fits(i, holds)) ? restedOptions : options
    if (spareRested) for (const p of toCome) {
      const hold = shortest(own(p).filter(rested))
      if (hold && mustFit.some((i) => fits(i, new Map([...holds, [p, hold]])))) holds.set(p, hold)
    }
    for (const item of options) {
      const charge = fits(item, holds)
      if (!charge) continue
      const gone = replaced(item)
      picked = [...picked.filter((c) => !gone.includes(c)), { item, charge }]
      item.pillars.forEach((p) => open.delete(p))
      return true
    }
    return false
  }

  const turn = (p: Pillar, toCome: Pillar[]) =>
    take(own(p), toCome) || take(shared(p).filter((i) => i.pillars.every((q) => open.has(q))), toCome)
  /** Lets an item that covers `p` and one carded Pillar replace that card, never one that covers a third Pillar. */
  const share = (p: Pillar, toCome: Pillar[]) =>
    take(shared(p).filter((i) => replaced(i).length === 1 && replaced(i)[0].item.pillars.every((q) => i.pillars.includes(q))), toCome)

  const openAfter = (p: Pillar) => focus.slice(focus.indexOf(p) + 1).filter((q) => open.has(q))
  for (const p of focus) if (open.has(p)) turn(p, openAfter(p))
  // A replacement can be shorter than the card it replaces, so look again until nothing more goes in.
  while (focus.some((p) => open.has(p) && (turn(p, openAfter(p)) || share(p, openAfter(p))))) { /* each round covers another Pillar */ }

  const place = (c: Pick) => Math.min(...c.item.pillars.map((p) => focus.indexOf(p)))
  return picked.sort((a, b) => place(a) - place(b))
}

/** The plan that leaves room for rested items, unless a Pillar would lose its card to it: a shared item can need that room. */
function coverRested(ranked: CatalogueItem[], focus: Pillar[], s: FocusSignals): Pick[] {
  const plain = cover(ranked, focus, s, false)
  const roomy = cover(ranked, focus, s, true)
  const covers = (plan: Pick[], p: Pillar) => plan.some((c) => c.item.pillars.includes(p))
  return focus.every((p) => covers(roomy, p) || !covers(plain, p)) ? roomy : plain
}

/** `items` is her plan, in tap order; `choices` is what else she may do when she picked one Pillar. */
export function pickFocus(catalogue: CatalogueItem[], focus: Pillar[], s: FocusSignals):
  { items: { item: CatalogueItem; pillar: Pillar; charge: Charge }[]; choices: { item: CatalogueItem; charge: Charge }[] } {
  const ranked = catalogue
    .filter((i) => allowedFor(i, focus) && i.energyFit.includes(s.energy) && !(i.light ? s.out : s.banned).has(i.id))
    .sort(better(s))
  const one = focus.length === 1
  const picked = one ? pickOne(ranked, s) : coverRested(ranked, focus, s)
  return {
    items: (one ? picked.slice(0, 1) : picked).map((p) => ({ ...p, pillar: filedUnder(p.item, focus) })),
    choices: one ? picked.slice(1) : [],
  }
}

const listed = (pillars: Pillar[]): string => {
  const names = SHOWN_ORDER.filter((p) => pillars.includes(p)).map((p) => FOCUS_PILLAR_NAME[p])
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0]
}

/** Her time in words: "your 45 minutes", "your hour", "your 1 hour 30 minutes", "your day". */
export function timeWords(minutes: number): string {
  const count = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`
  if (minutes >= 240) return 'your day'
  if (minutes === 60) return 'your hour'
  const hours = Math.floor(minutes / 60), rest = minutes % 60
  return `your ${[hours && count(hours, 'hour'), rest && count(rest, 'minute')].filter(Boolean).join(' ')}`
}

/** The "why" sentence of a focus plan: the Pillars of hers this covers, and her time. */
export const askedFor = (i: CatalogueItem, focus: Pillar[], minutes: number): string =>
  `You asked for ${listed(i.pillars.filter((p) => focus.includes(p)))}, and this fits ${timeWords(minutes)}.`

/** What she reads when a Pillar she picked has no card, or null when every one is covered. */
export function focusNote(catalogue: CatalogueItem[], focus: Pillar[], covered: Pillar[], energy: Energy, minutes: number): string | null {
  const got = focus.filter((p) => covered.includes(p))
  if (got.length === focus.length) return null
  if (got.length) return `Your ${minutes} minutes went to ${listed(got)}. The rest can wait for a longer day.`
  if (focus.length === 1) {
    const shortest = Math.min(...catalogue.filter((i) => allowedFor(i, focus) && i.energyFit.includes(energy)).map((i) => i.durationMin))
    if (Number.isFinite(shortest) && shortest > minutes) return `${listed(focus)} needs at least ${shortest} minutes. Add a little time, or pick something else.`
  }
  return `Nothing new for ${listed(focus)} fits right now. Add a little time, or pick something else.`
}
