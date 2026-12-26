import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { StaticRouter } from 'react-router-dom'
import type { Pillar, Suggestion } from '../functionClient/bestie'
import type { ServerDayPlan } from '../functionClient'

const h = vi.hoisted(() => ({
  plan: null as unknown,
  marketing: [] as { done: boolean }[],
}))

// The day needs the network and a browser; a server render shows what each plan looks like.
vi.mock('./viewer', () => ({ useViewer: () => (h.plan ? { kind: 'member', plan: h.plan } : { kind: 'visitor' }) }))
vi.mock('../functionClient', () => ({ functionClient: { bestie: {}, member: {} } }))
vi.mock('../../utils/wellnessApi', () => ({}))
vi.mock('../../hooks/useAdmin', () => ({ useAdmin: () => ({ isAdmin: false }) }))
vi.mock('./MorningCard', () => ({ useMorning: () => ({ day: 1, streak: null }), MorningCard: () => null, WrapUpHeader: ({ summary }: { summary: string }) => <p>wrap-up header: {summary}</p> }))
vi.mock('../reminders/Reminders', () => ({ ReminderAsk: () => null }))
vi.mock('../profile/Choices', () => ({
  MarketingAsk: ({ items }: { items: { done: boolean }[] }) => {
    h.marketing = items
    return null
  },
}))
vi.mock('./SuggestSheet', () => ({ SuggestSpot: () => <p>good spot</p> }))
vi.mock('../analytics/utm', () => ({ withUtm: (to: string) => to }))
vi.mock('../analytics/track', () => ({ track: vi.fn(), ctaClick: vi.fn() }))

import DayScreen from './DayScreen'

const meal = (id: string, title: string, over: Partial<Suggestion> = {}): Suggestion => ({
  id, slug: 'not-in-code', title, pillars: ['meal'], pillar: 'meal', minutes: 30, costAed: 77, light: false, outdoor: false,
  energyFit: ['steady'], why: `Why ${title}.`, newForYou: false, needsReflection: false, done: null, ...over,
})
const BOWL = meal('s1', 'Poke bowl', { choiceRank: 1 }), JUICE = meal('s2', 'Fresh juice', { choiceRank: 2, minutes: 15 }), MEZZE = meal('s3', 'Mezze plate', { choiceRank: 3, minutes: 20 })
const BREATH = meal('s0', 'One minute with Bestie', { slug: 'firstbreath', pillars: ['mindset'], pillar: 'mindset', done: { completionId: 'c0', at: '2026-12-24T05:00:00Z' } })

const day = (focus: Pillar[] | null, suggestions: Suggestion[], choices: Suggestion[] = [], note: string | null = null): ServerDayPlan => ({
  id: 'p1', date: '2026-12-24', engineVersion: 'bestie-11',
  checkIn: { energy: 'steady', minutes: 60, budgetAed: 200, goal: null, focus, area: 'JLT' }, suggestions, choices, note,
})
const show = (plan: ServerDayPlan | null) => {
  h.plan = plan
  return renderToStaticMarkup(<StaticRouter location="/plan/day"><DayScreen /></StaticRouter>).replace(/&#x27;/g, "'").replace(/&quot;/g, '"')
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-24T06:00:00Z')) // 10:00 in Dubai
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

/** The same card, ticked. */
const ticked = (s: Suggestion): Suggestion => ({ ...s, done: { completionId: `c-${s.id}`, at: '2026-12-24T05:50:00Z' } })
const DONE = { closed: true, grade: 'light' as const }
/** A one-Pillar day with these of its cards ticked. */
const mealDay = (cards: Suggestion[], done: string[] = [], over: Partial<ServerDayPlan> = {}) => {
  const seen = cards.map((s) => (done.includes(s.id) ? ticked(s) : s))
  return { ...day(['meal'], seen.filter((s) => s.choiceRank === 1), seen.filter((s) => s.choiceRank !== 1)), ring: done.length ? DONE : { closed: false, grade: null }, ...over }
}
it('a card says why only when it adds something, and never under a "Why this for you" label', () => {
  const html = show(day(['meal'], [meal('s1', 'Poke bowl', { choiceRank: 1, newForYou: true, why: 'New for you. Fits the time you have.' })], [meal('s2', 'Soup', { choiceRank: 2, why: 'You said low energy, so this one is gentle. Fits the time you have.' })]))
  expect(html).not.toMatch(/Why this for you|Fits the time you have|New for you\./)
  expect(html).toContain('new for you')
  expect(html).toContain('You said low energy, so this one is gentle.')
})

/** What she reads, without the tags. */
const words = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')
/** Every card, in the order shown, with whether it is ticked. */
const cardsOf = (html: string) => [...html.matchAll(/aria-checked="(true|false)" aria-label="(?:Mark|Undo) ([^"]+?)(?: as done)?"/g)].map((m) => [m[2], m[1] === 'true'])
const inOrder = (html: string, ...texts: string[]) => {
  const text = words(html)
  const at = texts.map((t) => text.indexOf(t))
  expect(at, texts.join(' | ')).not.toContain(-1)
  expect([...at].sort((a, b) => a - b)).toEqual(at)
}
const NO_CHOOSING = /Choose|None of these|Swap for something else|Skip today|Your pick/

describe('her day, one Pillar picked', () => {
  it("three cards: Bestie's pick, then the others, all in full, with nothing to choose, swap or skip", () => {
    const html = show(mealDay([BOWL, JUICE, MEZZE]))
    inOrder(html, 'Meal ideas for today', 'Do one, two or all three. Each fits your time on its own.', "Bestie's pick", 'Poke bowl', 'Why Poke bowl.', 'Other recommendations', 'Fresh juice', 'Why Fresh juice.', 'Mezze plate', 'Why Mezze plate.')
    expect(cardsOf(html)).toEqual([['Poke bowl', false], ['Fresh juice', false], ['Mezze plate', false]])
    expect(html).not.toMatch(NO_CHOOSING)
    expect(words(html)).not.toContain('77') // never a price
    expect(html).toContain('with Meal as your focus.')
  })
  it('two cards: one other', () => {
    const html = show(mealDay([BOWL, JUICE]))
    inOrder(html, 'Do one or both. Each fits your time on its own.', "Bestie's pick", 'Poke bowl', 'Other recommendations', 'Fresh juice')
  })
  it('one card: no line and no other recommendations, ticked or not', () => {
    for (const done of [[], ['s1']]) {
      const html = show(mealDay([BOWL], done))
      inOrder(html, 'Meal ideas for today', "Bestie's pick", 'Poke bowl')
      expect(html).not.toMatch(/Other recommendations|on its own|if you want more/)
      expect(html).not.toMatch(NO_CHOOSING)
    }
  })
  it('the pick was retired: the others show under Other recommendations', () => {
    const html = show(mealDay([JUICE, MEZZE]))
    inOrder(html, 'Meal ideas for today', 'Do one or both. Each fits your time on its own.', 'Other recommendations', 'Fresh juice', 'Mezze plate')
    expect(html).not.toContain("Bestie's pick")
    // One card left has nothing to be other than.
    expect(show(mealDay([MEZZE]))).not.toMatch(/Other recommendations|Bestie's pick|on its own/)
  })

  const ORDERS = [['s1', 's2', 's3'], ['s1', 's3', 's2'], ['s2', 's1', 's3'], ['s2', 's3', 's1'], ['s3', 's1', 's2'], ['s3', 's2', 's1']]
  it.each(ORDERS)('ticked in the order %s, %s, %s: the cards stay put, the line follows, and the first tick is the day', (...order) => {
    const lines = ['Meal done for today. The others are here if you want more.', 'Meal done for today. The other is here if you want more.', null]
    const minutes: Record<string, number> = { s1: 30, s2: 15, s3: 20 }
    for (const n of [1, 2, 3]) {
      const done = order.slice(0, n)
      const html = show(mealDay([BOWL, JUICE, MEZZE], done))
      expect(cardsOf(html)).toEqual([['Poke bowl', done.includes('s1')], ['Fresh juice', done.includes('s2')], ['Mezze plate', done.includes('s3')]])
      const line = lines[n - 1]
      if (line) expect(html).toContain(line)
      else expect(html).not.toContain('if you want more')
      expect(html).not.toContain('on its own')
      expect(words(html)).toContain('Light day')
      const sum = done.reduce((t, id) => t + minutes[id], 0)
      expect(words(html)).toContain(sum === 65 ? '1 hr 5 min in total' : `${sum} min in total`)
      expect(words(html)).toContain('1 of 1 done today.') // the date card
      expect(words(html)).toContain('Done for today. Wrap up your day when you’re ready.')
      expect(words(html)).not.toMatch(/\d of [23]/)
      expect(h.marketing).toEqual([{ id: 'day', pillar: 'meal', done: true }])
    }
  })
  it('the line is a polite live region that is there before she ticks', () => {
    const live = /<p aria-live="polite"[^>]*>([^<]*)<\/p>/
    expect(show(mealDay([BOWL, JUICE])).match(live)?.[1]).toContain('Do one or both.')
    expect(show(mealDay([BOWL, JUICE], ['s2'])).match(live)?.[1]).toContain('Meal done for today.')
    expect(show(mealDay([BOWL, JUICE], ['s1', 's2'])).match(live)?.[1]).toBe('')
  })
  it('before a tick: no total, since she need not do them all, and nothing is finished', () => {
    const html = words(show(mealDay([BOWL, JUICE, MEZZE])))
    expect(html).toContain('0 of 1 done today')
    expect(html).not.toMatch(/in total|Done for today|\d of [23]/)
    expect(html).toContain('Tick what you did.')
    expect(h.marketing).toEqual([{ id: 'day', pillar: 'meal', done: false }])
  })
  it('each ticked card has its feeling, photo, thought and "Where did you go?"', () => {
    const places = [{ id: 'v1', name: 'Reform Club', area: 'JLT', km: 1, mapsUrl: 'https://maps.example/v1' }]
    const full = [BOWL, JUICE, MEZZE].map((s) => ({ ...s, places, placeScope: 'nearby' as const, needsReflection: true }))
    const count = (html: string, text: string) => words(html).split(text).length - 1
    const html = show(mealDay(full, ['s1', 's3']))
    for (const text of ['How did it feel?', 'Add a photo', 'Add a thought (optional)', 'Where did you go?']) expect(count(html, text), text).toBe(2)
    expect(html.match(/Plan more like this"/g)!.length).toBeGreaterThanOrEqual(3)
    // Two thoughts on one screen: each label names its own box.
    const ids = [...html.matchAll(/<textarea id="([^"]+)"/g)].map((m) => m[1])
    expect(new Set(ids).size).toBe(2)
    for (const id of ids) expect(html).toContain(`for="${id}"`)
  })
  it('the minute she took with Bestie comes last, and neither finishes the day nor counts beside it', () => {
    const plan = (done: string[]) => {
      const p = mealDay([BOWL, JUICE], done)
      return { ...p, suggestions: [BREATH, ...p.suggestions] }
    }
    const before = show(plan([]))
    expect(cardsOf(before).map((c) => c[0])).toEqual(['Poke bowl', 'Fresh juice', 'One minute with Bestie'])
    expect(words(before)).toContain('0 of 1 done today')
    expect(before).toContain('Do one or both.')
    expect(h.marketing.every((i) => i.done)).toBe(false)
    expect(words(show(plan(['s2'])))).toContain('1 of 1 done today.')
    expect(h.marketing.every((i) => i.done)).toBe(true)
  })
  it('keeps this layout in the evening Wrap-up, and says nothing about what is still open', () => {
    vi.setSystemTime(new Date('2026-12-24T15:00:00Z'))
    const open = show(mealDay([BOWL, JUICE, MEZZE]))
    expect(open).toContain('wrap-up header: 0 of 1 done')
    expect(open).toContain('Meal ideas for today')
    const html = show(mealDay([BOWL, JUICE, MEZZE], ['s1']))
    expect(html).toContain('wrap-up header: 1 of 1 done')
    expect(cardsOf(html).map((c) => c[0])).toEqual(['Poke bowl', 'Fresh juice', 'Mezze plate'])
    expect(words(html)).toContain('Done for today.')
    expect(html).not.toMatch(/still open|Wrap up your day/)
  })
  it('a card she ticked was retired since: the server still has her day as done, and so does all of it', () => {
    const html = words(show(mealDay([JUICE, MEZZE], [], { ring: DONE })))
    expect(html).toContain('Meal done for today. The others are here if you want more.')
    expect(html).toContain('Light day')
    expect(html).toContain('1 of 1 done today.')
    expect(html).toContain('Done for today.')
    expect(html).not.toContain('in total') // its minutes are not known here
  })
})

describe('an empty plan', () => {
  const NOTE = 'Move needs at least 10 minutes. Add a little time, or pick something else.'
  it('shows why, and Check in again, instead of the ring and the list', () => {
    for (const at of ['2026-12-24T06:00:00Z', '2026-12-24T15:00:00Z']) {
      vi.setSystemTime(new Date(at))
      const html = show(day(['move'], [], [], NOTE))
      expect(html).toContain(NOTE)
      expect(html).toContain('Nothing planned for today yet.')
      expect(html).not.toContain('planned around you')
      expect(html.match(/Check in again</g)).toHaveLength(1)
      expect(html).not.toMatch(/0 of 0|in total|Today’s plan|ideas for today|Wrap up|wrap-up/)
    }
  })
  it('once every card is gone, says that is okay', () => {
    const html = show(day(['meal'], []))
    expect(html).toContain("That's okay. Check in again if you'd like something else.")
    expect(html).toContain('/plan/inputs?again=1')
  })
  it('keeps the ring and the list for the minute she took with Bestie', () => {
    const html = show(day(['move'], [BREATH], [], NOTE))
    expect(html).toContain(NOTE)
    expect(html).toContain('1 of 1 done today')
    expect(html).toContain('Undo One minute')
    expect(html).not.toContain('ideas for today')
  })
})

describe('her day, two Pillars picked', () => {
  const WALK = meal('s4', 'Sunset walk', { pillars: ['move'], pillar: 'move' })
  it('a card for each with Swap and Skip, a total, and no ideas list', () => {
    const html = show(day(['meal', 'move'], [WALK, BOWL]))
    expect(html).toContain('Today’s plan')
    expect(html.match(/Swap for something else"/g)?.length).toBeGreaterThanOrEqual(2)
    expect(html).toContain('1 hr in total')
    expect(html).toContain('0 of 2 done today')
    expect(html).not.toMatch(/ideas for today|Other recommendations/)
    expect(html).toContain('with Move and Meal as your focus.')
  })
  it('once both are skipped, does not say where her time went', () => {
    const html = show(day(['meal', 'move'], [], [], 'Move fills your 15 minutes. Save the rest for a longer day.'))
    expect(html).toContain("That's okay.")
    expect(html).not.toContain('Save the rest')
  })
  it('says when one of them did not fit', () => {
    const note = 'Move fills your 15 minutes. Save the rest for a longer day.'
    expect(show(day(['meal', 'move'], [WALK], [], note))).toContain(note)
  })
})

it('a plan from the old server still shows, with no focus named', () => {
  const { choices: _c, note: _n, ...old } = day(null, [BOWL])
  const { focus: _f, ...checkIn } = old.checkIn
  const html = show({ ...old, checkIn })
  expect(html).toContain('Today’s plan')
  expect(html).toContain('Planned around your steady energy and 1 hr.')
  expect(cardsOf(html)).toEqual([['Poke bowl', false]])
  expect(html).toContain('30 min in total')
  expect(html).toContain('Swap for something else')
  expect(html).toContain('Skip today')
})

describe('a visitor', () => {
  const memory = (entries: [string, string][] = []) => {
    const m = new Map(entries)
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }
  }
  /** Her answers, on a device where today's free day is open (or not). `ticked` is what she has done today. */
  const answered = (answers: object, { open = true, ticked = [] as string[] } = {}) => {
    vi.stubGlobal('sessionStorage', memory([
      ['wb_plan_inputs', JSON.stringify({ energy: 'Steady', minutes: 60, budget: 200, area: 'JLT', ...answers })],
      ...(open ? [['wb_free_day_unlocked', 'a@example.test'] as [string, string]] : []),
    ]))
    vi.stubGlobal('localStorage', memory(ticked.length ? [['wb_tracker_v1', JSON.stringify({ '2026-12-24': { items: [], done: ticked } })]] : []))
  }
  const cards = (html: string) => cardsOf(html).map((c) => String(c[0]))

  it('one Pillar: the same day as a Member', () => {
    answered({ focus: ['meal'] })
    const html = show(null)
    inOrder(html, 'Meal ideas for today', 'Do one, two or all three. Each fits your time on its own.', "Bestie's pick", 'Other recommendations')
    expect(cards(html)).toHaveLength(3)
    expect(words(html)).toContain('0 of 1 done today')
    expect(html).not.toMatch(NO_CHOOSING)
    expect(html).not.toContain('in total')
  })
  it('a tick on any card is there after a reload, finishes her day, and moves nothing', () => {
    answered({ focus: ['meet_up'], minutes: 30 })
    const before = cards(show(null))
    expect(before).toHaveLength(3)
    const ids: Record<string, string> = { 'Walk-and-talk with a friend': 'friendwalk', 'Tea with a friend, at home or on a call': 'teafriend', "Message a friend you haven't seen in a while": 'reachout' }
    expect(before.every((t) => ids[t])).toBe(true)
    for (const title of before) {
      answered({ focus: ['meet_up'], minutes: 30 }, { ticked: [ids[title]] })
      const html = show(null)
      expect(cardsOf(html)).toEqual(before.map((t) => [t, t === title]))
      expect(html).toContain('Meet done for today. The others are here if you want more.')
      expect(words(html)).toContain('day · Join to keep your Full days')
      expect(words(html)).toMatch(/\d+ min in total/)
      expect(words(html)).toContain('1 of 1 done today.')
      expect(words(html)).toContain('Done for today. Bestie learns from your ticks.')
    }
  })
  it('two Pillars: a card for each with Swap, in tap order', () => {
    answered({ focus: ['meal', 'move'] })
    const html = show(null)
    expect(html).toContain('Today’s plan')
    expect(cards(html)).toHaveLength(2)
    expect(html).toContain('Swap for something else')
    expect(html).not.toContain('Other recommendations')
    expect(html).not.toContain('Rest')
  })
  it('says when one of them did not fit', () => {
    answered({ focus: ['meal', 'move'], minutes: 15 })
    expect(show(null)).toContain('Meal fills your 15 minutes. Save the rest for a longer day.')
  })
  it('nothing fits: says why, and the minute she took with Bestie does not finish her day', () => {
    answered({ focus: ['move'], minutes: 5 })
    const html = show(null)
    expect(html).toContain('Move needs at least 10 minutes. Add a little time, or pick something else.')
    expect(html).not.toMatch(/0 of 0|in total|Today’s plan|ideas for today/)
    answered({ focus: ['move'], minutes: 5 }, { ticked: ['firstbreath'] })
    const breath = show(null)
    expect(breath).toContain('1 of 1 done today')
    expect(breath).not.toMatch(/Done for today|Light day/)
  })
  it('before she Joins: counts her picks, and never says an empty day is ready', () => {
    answered({ focus: ['meal'] }, { open: false, ticked: ['firstbreath'] })
    const html = show(null)
    expect(html).toContain('3 picks')
    expect(html).not.toMatch(/3 picks ·/) // she need not do them all
    expect(html).toContain('Your day is ready')
    answered({ focus: ['move'], minutes: 5 }, { open: false })
    const none = show(null)
    expect(none).toContain('Move needs at least 10 minutes.')
    expect(none).not.toMatch(/Your day is ready|0 picks| · 0 min/)
    expect(none.match(/Check in again</g)).toHaveLength(1)
  })
  it('who answered in the old app today keeps her plan', () => {
    answered({ goals: ['Connect'], minutes: 120 })
    const html = show(null)
    expect(html).toContain('Today’s plan')
    expect(cards(html)).toHaveLength(4)
    expect(html).toContain('with Move, Meal, Me Time and Meet as your focus.')
  })
})

describe('Done something else today?', () => {
  it('sits right under the recommendations, for a Member, on an empty day too', () => {
    const html = show(day(['meal'], [BOWL], [JUICE]))
    expect(html.indexOf('Done something else today?')).toBeGreaterThan(html.indexOf('Fresh juice'))
    expect(html.indexOf('good spot')).toBeGreaterThan(html.indexOf('Done something else today?'))
    expect(show(day(['meal'], []))).toContain('Done something else today?')
  })
  it('is not shown to a visitor', () => {
    expect(show(null)).not.toContain('Done something else today?')
  })
})
