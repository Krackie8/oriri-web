/**
 * Picking a day for the Pillars she chose at Check-in (bestie-11). Pure: `bestie.ts` works out the signals
 * and stores what comes back. One Pillar gives her a pick and up to two more choices; two or more give one card
 * each, in the order she tapped them. Rules: docs/superpowers/specs/2026-12-24-focus-and-status-design.md.
 */
import type { CatalogueItem } from './bestie.ts'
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
const CHOICES = 3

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

/** One Pillar: the best three, with a free one when one fits and, after two hard Move days, a gentle one. */
function choose(ranked: CatalogueItem[], s: FocusSignals): Pick[] {
  const fitting = ranked.flatMap((item) => {
    const charge = s.fitIn(item, s.budgetAed, s.minutes)
    return charge ? [{ item, charge }] : []
  })
  const top = fitting.slice(0, CHOICES)
  const free = (p: Pick) => p.charge.cost === 0
  const gentle = (p: Pick) => p.item.intensity === 1
  if (!top.some(free)) {
    const pick = fitting.find(free)
    if (pick) top[top.length - 1] = pick
  }
  if (s.hardMoveStreak && !top.some(gentle)) {
    const pick = fitting.find(gentle)
    const last = top.length - 1
    const onlyFreeIsLast = top.filter(free).length === 1 && free(top[last])
    if (pick) top[onlyFreeIsLast ? last - 1 : last] = pick
  }
  return top
}

/**
 * Two or more Pillars: a card for each, in tap order. An item that covers two is taken only when the Pillar whose
 * turn it is has nothing of its own that fits, and the other is still open.
 */
function cover(ranked: CatalogueItem[], focus: Pillar[], s: FocusSignals): Pick[] {
  const picked: Pick[] = []
  const open = new Set(focus)
  let time = s.minutes
  let money = s.budgetAed

  /** The minutes to hold back for a Pillar still to come: its shortest light item. Light items are free, so no money is held. */
  const shortestLight = (p: Pillar) => Math.min(...ranked
    .filter((i) => i.light && i.pillars.length === 1 && i.pillars[0] === p)
    .map((i) => s.fitIn(i, money, time)).filter((c) => c !== null).map(timeOf))

  /** Takes the best of `options`, or returns false when none fits. */
  const take = (options: CatalogueItem[], toCome: Pillar[]): boolean => {
    const holds = new Map<Pillar, number>()
    // An item needs no time held for a Pillar it covers itself.
    const fits = (i: CatalogueItem, held: Map<Pillar, number>) =>
      s.fitIn(i, money, time - [...held].reduce((t, [p, minutes]) => t + (i.pillars.includes(p) ? 0 : minutes), 0))
    // Tap order, and only while something here still fits: so the last tapped is the first to lose its hold.
    for (const p of toCome) {
      const minutes = shortestLight(p)
      if (Number.isFinite(minutes) && options.some((i) => fits(i, new Map([...holds, [p, minutes]])))) holds.set(p, minutes)
    }
    for (const item of options) {
      const charge = fits(item, holds)
      if (!charge) continue
      picked.push({ item, charge })
      item.pillars.forEach((p) => open.delete(p))
      time -= timeOf(charge)
      money -= charge.cost
      return true
    }
    return false
  }

  focus.forEach((p, turn) => {
    if (!open.has(p)) return
    const options = ranked.filter((i) => i.pillars.includes(p) && i.pillars.every((q) => open.has(q)))
    const toCome = focus.slice(turn + 1).filter((q) => open.has(q))
    if (!take(options.filter((i) => i.pillars.length === 1), toCome)) take(options.filter((i) => i.pillars.length > 1), toCome)
  })
  return picked
}

/** `items` is her plan, in tap order; `choices` is what else she may choose when she picked one Pillar. */
export function pickFocus(catalogue: CatalogueItem[], focus: Pillar[], s: FocusSignals):
  { items: { item: CatalogueItem; pillar: Pillar; charge: Charge }[]; choices: { item: CatalogueItem; charge: Charge }[] } {
  const ranked = catalogue
    .filter((i) => allowedFor(i, focus) && i.energyFit.includes(s.energy) && !(i.light ? s.out : s.banned).has(i.id))
    .sort(better(s))
  const one = focus.length === 1
  const picked = one ? choose(ranked, s) : cover(ranked, focus, s)
  return {
    items: (one ? picked.slice(0, 1) : picked).map((p) => ({ ...p, pillar: filedUnder(p.item, focus) })),
    choices: one ? picked.slice(1) : [],
  }
}

const listed = (pillars: Pillar[]): string => {
  const names = SHOWN_ORDER.filter((p) => pillars.includes(p)).map((p) => FOCUS_PILLAR_NAME[p])
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0]
}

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
