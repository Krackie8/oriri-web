import { describe, expect, it } from 'vitest'
import { dayCopy } from './dayCopy'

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
