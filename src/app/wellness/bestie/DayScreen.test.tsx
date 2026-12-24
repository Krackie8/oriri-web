import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { StaticRouter } from 'react-router-dom'
import type { Pillar, Suggestion } from '../functionClient/bestie'
import type { ServerDayPlan } from '../functionClient'

const h = vi.hoisted(() => ({
  plan: null as unknown,
  lists: [] as { options: { id: string }[]; onPick: (id: string) => unknown; onNone?: () => unknown; title?: string; busy?: boolean }[],
  choose: vi.fn(),
  skip: vi.fn(),
  track: vi.fn(),
}))

// The day needs the network and a browser; a server render shows what each plan looks like, and her taps are called by hand.
vi.mock('./viewer', () => ({ useViewer: () => (h.plan ? { kind: 'member', plan: h.plan } : { kind: 'visitor' }) }))
vi.mock('../functionClient', () => ({ functionClient: { bestie: { choose: h.choose, skip: h.skip }, member: {} } }))
vi.mock('../../utils/wellnessApi', () => ({}))
vi.mock('../../hooks/useAdmin', () => ({ useAdmin: () => ({ isAdmin: false }) }))
vi.mock('./MorningCard', () => ({ useMorning: () => ({ day: 1, streak: null }), MorningCard: () => null, WrapUpHeader: () => <p>wrap-up header</p> }))
vi.mock('../reminders/Reminders', () => ({ ReminderAsk: () => null }))
vi.mock('../profile/Choices', () => ({ MarketingAsk: () => null }))
vi.mock('./SuggestSheet', () => ({ SuggestSpot: () => null }))
vi.mock('../analytics/utm', () => ({ withUtm: (to: string) => to }))
vi.mock('../analytics/track', () => ({ track: h.track, ctaClick: vi.fn() }))
vi.mock('./ChoiceList', async (orig) => {
  const mod = await orig<typeof import('./ChoiceList')>()
  return {
    ...mod,
    ChoiceList: (p: Parameters<typeof mod.ChoiceList>[0]) => {
      h.lists.push(p)
      return <mod.ChoiceList {...p} />
    },
  }
})

import DayScreen from './DayScreen'

const meal = (id: string, title: string, over: Partial<Suggestion> = {}): Suggestion => ({
  id, slug: 'not-in-code', title, pillars: ['meal'], pillar: 'meal', minutes: 30, costAed: 77, light: false, outdoor: false,
  energyFit: ['steady'], why: `Why ${title}.`, newForYou: false, needsReflection: false, done: null, ...over,
})
const BOWL = meal('s1', 'Poke bowl'), JUICE = meal('s2', 'Fresh juice'), MEZZE = meal('s3', 'Mezze plate')
const BREATH = meal('s0', 'One minute with Bestie', { slug: 'firstbreath', pillars: ['mindset'], pillar: 'mindset', done: { completionId: 'c0', at: '2026-12-24T05:00:00Z' } })

const day = (focus: Pillar[] | null, suggestions: Suggestion[], choices: Suggestion[] = [], note: string | null = null): ServerDayPlan => ({
  id: 'p1', date: '2026-12-24', engineVersion: 'bestie-11',
  checkIn: { energy: 'steady', minutes: 60, budgetAed: 200, goal: null, focus, area: 'JLT' }, suggestions, choices, note,
})
const show = (plan: ServerDayPlan | null) => {
  h.plan = plan
  h.lists.length = 0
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

describe('her day, one Pillar picked', () => {
  it('three options: the pick first, then two she may choose instead, with no Swap, Skip or price', () => {
    const html = show(day(['meal'], [BOWL], [JUICE, MEZZE]))
    expect(html).toContain("Bestie's pick for Meal")
    expect(html).toContain("Bestie's pick is first. Two more below if you'd rather.")
    const at = ['Poke bowl', 'Or choose one of these', 'Fresh juice', 'Mezze plate', 'None of these today'].map((t) => html.lastIndexOf(t))
    expect(at.every((x) => x > 0)).toBe(true)
    expect([...at].sort((a, b) => a - b)).toEqual(at)
    expect(html).not.toContain('Swap for something else')
    expect(html).not.toContain('Skip today')
    expect(html.replace(/<[^>]*>/g, ' ')).not.toContain('77')
    expect(html).toContain('0 of 1 done today')
    expect(html).toContain('with Meal as your focus.')
  })
  it('two options: one more', () => {
    expect(show(day(['meal'], [BOWL], [JUICE]))).toContain("Bestie's pick is first. One more below if you'd rather.")
  })
  it('one option: no line and no list, and Swap and Skip as on any card', () => {
    const html = show(day(['meal'], [BOWL]))
    expect(html).toContain("Bestie's pick for Meal")
    expect(html).not.toContain("Bestie's pick is first.")
    expect(html).not.toContain('Or choose one of these')
    expect(html).toContain('Swap for something else')
    expect(html).toContain('Skip today')
  })
  it('one option, swapped for another: her pick, with no line', () => {
    const html = show(day(['meal'], [{ ...BOWL, choiceRank: null }]))
    expect(html).toContain('Your pick for Meal')
    expect(html).not.toContain("Bestie's pick")
  })
  it('after she chooses another it is her pick, reload or not, until she goes back', () => {
    const [bowl, juice] = [{ ...BOWL, choiceRank: 1 }, { ...JUICE, choiceRank: 2 }]
    const hers = show(day(['meal'], [juice], [bowl]))
    expect(hers).toContain('Your pick for Meal')
    expect(hers).toContain('Or choose one of these')
    expect(hers).not.toContain("Bestie's pick")
    const back = show(day(['meal'], [bowl], [juice]))
    expect(back).toContain("Bestie's pick for Meal")
    expect(back).toContain("Bestie's pick is first. One more below if you'd rather.")
  })
  it('the choices leave out the reason they all share', () => {
    const html = show(day(['meal'], [BOWL], [{ ...JUICE, newForYou: true }]))
    expect(html).toContain('30 min · New for you')
    expect(html).not.toContain('Why Fresh juice.')
    expect(html).toContain('Why Poke bowl.')
  })
  it('her pick comes before the minute she took with Bestie', () => {
    const html = show(day(['meal'], [BREATH, BOWL], [JUICE]))
    expect(html.indexOf('Mark Poke bowl')).toBeLessThan(html.indexOf('Undo One minute'))
    expect(html.indexOf('Fresh juice')).toBeLessThan(html.indexOf('Undo One minute'))
  })
  it('looks the same in the evening, when the day turns into the Wrap-up', () => {
    vi.setSystemTime(new Date('2026-12-24T15:00:00Z'))
    const html = show(day(['meal'], [BOWL], [JUICE]))
    expect(html).toContain('wrap-up header')
    expect(html).toContain("Bestie's pick for Meal")
    expect(html).toContain('Or choose one of these')
  })
  it('once ticked, says she is done for today', () => {
    expect(show(day(['meal'], [{ ...BOWL, done: { completionId: 'c1', at: '2026-12-24T05:50:00Z' } }]))).toContain('Done for today. Wrap up your day')
  })
})

describe('her one Pillar, when the pick was retired during the day', () => {
  it('shows the choices alone, with nothing to turn down', () => {
    for (const at of ['2026-12-24T06:00:00Z', '2026-12-24T15:00:00Z']) {
      vi.setSystemTime(new Date(at))
      const html = show(day(['meal'], [], [JUICE, MEZZE]))
      expect(html).toContain('Choose one for Meal')
      expect(html).toContain('These still fit your day')
      expect(html).toContain('Fresh juice')
      expect(html).toContain('Mezze plate')
      expect(html).not.toMatch(/None of these today|That's okay|pick is first|0 of 0|in total|Wrap up|wrap-up/)
      expect(html.match(/Check in again</g)).toHaveLength(1)
    }
  })
  it('keeps the minute she took with Bestie below them', () => {
    const html = show(day(['meal'], [BREATH], [JUICE]))
    expect(html.indexOf('Fresh juice')).toBeLessThan(html.indexOf('Undo One minute'))
    expect(html).not.toContain("That's okay")
    expect(html).not.toContain('Done for today')
  })
  it('Choose works without a pick', async () => {
    show(day(['meal'], [], [JUICE, MEZZE]))
    h.choose.mockResolvedValue({ ok: true, data: { outcome: 'planned', plan: day(['meal'], [MEZZE], [JUICE]) } })
    await h.lists[0].onPick('s3')
    expect(h.choose.mock.calls).toEqual([['s3']])
    expect(h.track).toHaveBeenCalledWith('plan_item_choose', { from: '', to: 's3' })
  })
})

describe('choosing', () => {
  it('Choose asks Bestie for that one, once, and tracks it', async () => {
    show(day(['meal'], [BOWL], [JUICE, MEZZE]))
    h.choose.mockResolvedValue({ ok: true, data: { outcome: 'planned', plan: day(['meal'], [MEZZE], [BOWL, JUICE]) } })
    await h.lists[0].onPick('s3')
    expect(h.choose.mock.calls).toEqual([['s3']])
    expect(h.track).toHaveBeenCalledWith('plan_item_choose', { from: 's1', to: 's3' })
  })
  it('a choice that is no longer offered is not tracked as made', async () => {
    show(day(['meal'], [BOWL], [JUICE]))
    h.choose.mockResolvedValue({ ok: true, data: { outcome: 'notOffered' } })
    await h.lists[0].onPick('s2')
    expect(h.track).not.toHaveBeenCalledWith('plan_item_choose', expect.anything())
  })
  it('None of these today skips the pick', async () => {
    show(day(['meal'], [BOWL], [JUICE]))
    h.skip.mockResolvedValue({ ok: true, data: { outcome: 'planned', plan: day(['meal'], []) } })
    await h.lists[0].onNone!()
    expect(h.skip.mock.calls).toEqual([['s1']])
  })
})

describe('an empty plan', () => {
  const NOTE = 'Move needs at least 10 minutes. Add a little time, or pick something else.'
  it('shows why, and Check in again, instead of the ring and the list', () => {
    for (const at of ['2026-12-24T06:00:00Z', '2026-12-24T15:00:00Z']) {
      vi.setSystemTime(new Date(at))
      const html = show(day(['move'], [], [], NOTE))
      expect(html).toContain(NOTE)
      expect(html.match(/Check in again</g)).toHaveLength(1)
      expect(html).not.toMatch(/0 of 0|in total|Today’s plan|pick for|Wrap up|wrap-up/)
    }
  })
  it('after None of these today, says that is okay', () => {
    const html = show(day(['meal'], []))
    expect(html).toContain("That's okay. Check in again if you'd like something else.")
    expect(html).toContain('/plan/inputs?again=1')
  })
  it('keeps the ring and the list for the minute she took with Bestie', () => {
    const html = show(day(['move'], [BREATH], [], NOTE))
    expect(html).toContain(NOTE)
    expect(html).toContain('1 of 1 done today')
    expect(html).toContain('Undo One minute')
    expect(html).not.toContain("Bestie's pick for")
  })
})

describe('her day, two Pillars picked', () => {
  const WALK = meal('s4', 'Sunset walk', { pillars: ['move'], pillar: 'move' })
  it('a card for each with Swap and Skip, and no choices', () => {
    const html = show(day(['meal', 'move'], [WALK, BOWL]))
    expect(html).toContain('Today’s plan')
    expect(html.match(/Swap for something else"/g)?.length).toBeGreaterThanOrEqual(2)
    expect(html).not.toContain('Or choose one of these')
    expect(html).toContain('with Move and Meal as your focus.')
  })
  it('once both are skipped, does not say where her time went', () => {
    const html = show(day(['meal', 'move'], [], [], 'Your 15 minutes went to Move. The rest can wait for a longer day.'))
    expect(html).toContain("That's okay.")
    expect(html).not.toContain('went to')
  })
  it('says when one of them did not fit', () => {
    const note = 'Your 15 minutes went to Move. The rest can wait for a longer day.'
    expect(show(day(['meal', 'move'], [WALK], [], note))).toContain(note)
  })
})

it('a plan from the old server still shows, with no focus named', () => {
  const { choices: _c, note: _n, ...old } = day(null, [BOWL])
  const { focus: _f, ...checkIn } = old.checkIn
  const html = show({ ...old, checkIn })
  expect(html).toContain('Today’s plan')
  expect(html).toContain('Planned around your steady energy and 1 hr.')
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
  const cards = (html: string) => [...html.matchAll(/(?:Mark|Undo) ([^"]+?)(?: as done)?"/g)].map((m) => m[1])

  it('one Pillar: a pick and two more, with no Swap', () => {
    answered({ focus: ['meal'] })
    const html = show(null)
    expect(html).toContain("Bestie's pick for Meal")
    expect(html).toContain("Bestie's pick is first. Two more below if you'd rather.")
    expect(html).toContain('Or choose one of these')
    expect(cards(html)).toHaveLength(1)
    expect(h.lists[0].options).toHaveLength(2)
    expect(html).toContain('0 of 1 done today')
    expect(html).not.toContain('Swap for something else')
    expect(html).not.toContain('Skip today')
  })
  it('chooses another, still hers after a reload, and can go back; nothing is sent', async () => {
    answered({ focus: ['meal'] })
    const [first] = cards(show(null))
    const { id, title } = h.lists[0].options[1] as { id: string; title: string }
    await h.lists[0].onPick(id)
    const hers = show(null)
    expect(cards(hers)).toEqual([title])
    expect(hers).toContain('Your pick for Meal')
    expect(hers).not.toContain("Bestie's pick")
    const back = (h.lists[0].options as { id: string; title: string }[]).find((o) => o.title === first)!
    await h.lists[0].onPick(back.id)
    expect(show(null)).toContain("Bestie's pick for Meal")
    expect(h.track).toHaveBeenCalledWith('plan_item_choose', { from: back.id, to: id })
    expect(h.choose).not.toHaveBeenCalled()
  })
  it('None of these today ends the Pillar, reload or not', async () => {
    answered({ focus: ['meal'] })
    show(null)
    await h.lists[0].onNone!()
    const html = show(null)
    expect(html).toContain("That's okay. Check in again if you'd like something else.")
    expect(html.match(/Check in again</g)).toHaveLength(1)
    expect(html).not.toMatch(/0 of 0|in total|Today’s plan|pick for|Or choose/)
    expect(h.skip).not.toHaveBeenCalled()
  })
  it('the choices go once she ticks', () => {
    answered({ focus: ['meet_up'], minutes: 30 })
    expect(show(null)).toContain('Or choose one of these')
    answered({ focus: ['meet_up'], minutes: 30 }, { ticked: ['friendwalk'] })
    const html = show(null)
    expect(cards(html)).toEqual(['Walk-and-talk with a friend'])
    expect(html).toContain("Bestie's pick for Meet")
    expect(html).not.toMatch(/Or choose one of these|pick is first/)
    expect(html).toContain('Done for today.')
  })
  it('two Pillars: a card for each with Swap, in tap order, and no choices', () => {
    answered({ focus: ['meal', 'move'] })
    const html = show(null)
    expect(html).toContain('Today’s plan')
    expect(cards(html)).toHaveLength(2)
    expect(html).toContain('Swap for something else')
    expect(html).not.toContain('Or choose one of these')
    expect(html).not.toContain('Rest')
  })
  it('says when one of them did not fit', () => {
    answered({ focus: ['meal', 'move'], minutes: 15 })
    expect(show(null)).toContain('Your 15 minutes went to Meal. The rest can wait for a longer day.')
  })
  it('nothing fits: says why, and the minute she took with Bestie does not finish her day', () => {
    answered({ focus: ['move'], minutes: 5 })
    const html = show(null)
    expect(html).toContain('Move needs at least 10 minutes. Add a little time, or pick something else.')
    expect(html).not.toMatch(/0 of 0|in total|Today’s plan|pick for/)
    answered({ focus: ['move'], minutes: 5 }, { ticked: ['firstbreath'] })
    const breath = show(null)
    expect(breath).toContain('1 of 1 done today')
    expect(breath).not.toMatch(/Done for today|Light day/)
  })
  it('before she Joins: counts her picks, and never says an empty day is ready', () => {
    answered({ focus: ['meal'] }, { open: false, ticked: ['firstbreath'] })
    const html = show(null)
    expect(html).toContain('1 pick · ')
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
