import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { JOIN_PERKS } from './JoinCard'
import { dayCopy } from './dayCopy'
import { PILLARS } from './picks'

// #82: the site says "Join" (DEC-021) and promises only what Bestie does today.
const PROMISES = /waitlist|swipe|week ahead|weekly planner|whole week|priority places|membership opens|every day planned|is for members/i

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
