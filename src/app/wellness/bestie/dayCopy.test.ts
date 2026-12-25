import { describe, expect, it } from 'vitest'
import { dayCopy, learnsIntro, learnsStepOn, learnsSteps } from './dayCopy'

describe('dayCopy: what the Day plan says to who is looking', () => {
  it('a Member is never told she is on a free day or asked to Join', () => {
    const c = dayCopy(true)
    for (const line of Object.values(c)) expect(String(line)).not.toMatch(/free trial|free day|today only|membership|join free|is for members|waitlist/i)
    expect(c.badge).toBe('Member')
    expect(c.showJoin).toBe(false)
  })
  it('a visitor is asked to Join free, with no promises Bestie does not keep', () => {
    const c = dayCopy(false)
    expect(c.badge).toBe('Free day')
    expect(c.learnsIntro).toMatch(/Join free/)
    expect(c.showJoin).toBe(true)
    for (const line of Object.values({ ...c, lockedTitle: c.lockedTitle('Thursday') }))
      expect(String(line)).not.toMatch(/waitlist|membership|is for members|every day planned|whole week|swipe/i)
  })
})

describe('"A planner that learns you": the day it names is her real day', () => {
  it('a Member sees the day she is on, for her first seven days', () => {
    expect(learnsIntro(true, 1)).toMatch(/^This is day 1\./)
    expect(learnsIntro(true, 5)).toMatch(/^This is day 5\./)
    expect(learnsIntro(true, 7)).toMatch(/^This is day 7\./)
  })
  it('after that, or while her day is unknown, the card is gone', () => {
    expect(learnsIntro(true, 8)).toBeNull()
    expect(learnsIntro(true, 34)).toBeNull()
    expect(learnsIntro(true, undefined)).toBeNull()
  })
  it('says what today was planned around, with her focus', () => {
    expect(learnsSteps('Steady', 60, ['meal'])[0].text).toBe('Planned around your steady energy, 1 hr, with Meal as your focus.')
    expect(learnsSteps('Low', 120, ['meet_up', 'move'])[0].text).toBe('Planned around your low energy, 2 hrs, with Move and Meet as your focus.')
  })
  it('reads as a sentence for every time tile and a typed time', () => {
    const said = [15, 30, 60, 120, 240, 45].map((m) => learnsSteps('Steady', m, ['meal'])[0].text.split(', ')[1])
    expect(said).toEqual(['15 min', '30 min', '1 hr', '2 hrs', 'half a day', '45 min'])
    expect(learnsSteps('Steady', 240, [])[0].text).toBe('Planned around your steady energy and half a day.')
  })
  it('leaves the focus out of a plan made before she could pick one', () => {
    expect(learnsSteps('Steady', 60, [])[0].text).toBe('Planned around your steady energy and 1 hr.')
  })
  it('a visitor is on day 1', () => expect(learnsIntro(false, undefined)).toMatch(/^This is day 1\./))
  it('marks the step she has reached', () => expect([1, 2, 3, 6, 7].map(learnsStepOn)).toEqual([0, 0, 1, 1, 2]))
})
