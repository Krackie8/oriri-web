import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { JOIN_PERKS } from './JoinCard'
import { dayCopy, learnsSteps } from './dayCopy'
import { PILLARS } from './picks'

// #82: the site says "Join" (DEC-021) and promises only what Bestie does today.
const PROMISES = /waitlist|swipe|week ahead|weekly planner|whole week|priority places|membership opens|every day planned|is for members|bestie nearby|matches you|bestie will/i

describe('Join copy keeps its promises', () => {
  it('the Join card lists only what Joining gives today', () => {
    expect(JOIN_PERKS.length).toBe(4)
    for (const p of JOIN_PERKS) expect(p).not.toMatch(PROMISES)
  })

  it('the Day plan never promises unbuilt features, to a visitor or a Member', () => {
    for (const member of [true, false]) {
      const c = dayCopy(member)
      for (const line of Object.values({ ...c, lockedTitle: c.lockedTitle('Thursday') })) expect(String(line)).not.toMatch(PROMISES)
    }
  })

  it('"A planner that learns you" lists only what Bestie does today', () => {
    const steps = learnsSteps('Steady', '1 hour', 'Move more')
    expect(steps.map((s) => s.day)).toEqual(['Today', 'Day 3', 'Day 7'])
    for (const s of steps) expect(s.text).not.toMatch(PROMISES)
  })

  it('the weekly recap and the prerendered pages make no such promise', () => {
    const recap = readFileSync(new URL('./WeeklyRecap.tsx', import.meta.url), 'utf8')
    expect(recap).not.toMatch(PROMISES)
    const prerender = readFileSync(new URL('../../../../scripts/seo-pages.mjs', import.meta.url), 'utf8')
    expect(prerender).not.toMatch(/'\/membership'/)
    expect(prerender).not.toMatch(PROMISES)
  })

  it('the pillar picks promise no members-only swipe', () => {
    for (const p of PILLARS) {
      expect(p.covers).not.toMatch(PROMISES)
      for (const k of p.picks) expect(`${k.title} ${k.meta}`).not.toMatch(PROMISES)
    }
  })

  it('the SEO pages (titles, descriptions and prerendered text) make no such promise', () => {
    const seo = JSON.parse(readFileSync(new URL('../seo.json', import.meta.url), 'utf8'))
    expect(seo.pages['/membership']).toBeUndefined()
    for (const [path, page] of Object.entries<any>(seo.pages)) {
      const all = [page.title, page.description, page.h1, ...(page.text ?? [])].join(' ')
      expect(all, path).not.toMatch(PROMISES)
    }
  })
})
