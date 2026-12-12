import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { planLink } from './planLink'

describe('the Profile’s plan button', () => {
  it('opens today’s plan when she has one, and the Check-in when she doesn’t', () => {
    expect(planLink({ ok: true, data: { outcome: 'planned', plan: {} as never } })).toEqual({ label: 'Today’s plan', to: '/plan/day' })
    expect(planLink({ ok: true, data: { outcome: 'none' } })).toEqual({ label: 'Plan my day', to: '/plan/inputs' })
  })
  it('still works while loading or when Bestie can’t be reached', () => {
    expect(planLink(null)).toEqual({ label: 'Today’s plan', to: '/bestie' })
    expect(planLink({ ok: false, error: {} as never })).toEqual({ label: 'Today’s plan', to: '/bestie' })
  })
  it('sits above her Levels, once', () => {
    const src = readFileSync(new URL('./MemberProfilePage.tsx', import.meta.url), 'utf8')
    expect(src.split('{plan.label}')).toHaveLength(2)
    expect(src.indexOf('{plan.label}')).toBeLessThan(src.indexOf('<SpiderChart'))
  })
})
