import { describe, expect, it } from 'vitest'
import { ACTIVITIES, pickOut, slugsOf } from './activityWords'
import { CATALOGUE_SEED } from './catalogueSeed'
import { HOME_AREAS } from './join'

const act = (t: string) => pickOut(t).activity

describe('pickOut: the parts of her words Bestie may use', () => {
  it('takes the activity, the area and whether she had company, and nothing else', () => {
    expect(pickOut('Met Sara at JLT for padel')).toEqual({ activity: 'padel', area: 'Jumeirah Lake Towers (JLT)', withSomeone: true })
    expect(pickOut('Coffee with Sara after my scan')).toEqual({ activity: 'coffee', area: null, withSomeone: true })
    expect(pickOut('8am yoga')).toEqual({ activity: 'yoga', area: null, withSomeone: false })
    expect(pickOut('Repotted the cat')).toEqual({ activity: null, area: null, withSomeone: false })
  })
  it('only ever returns a key and an area from our own lists', () => {
    const keys = new Set(ACTIVITIES.map((a) => a.key))
    for (const t of ['Sara Haddad 0501234567', 'chemo then padel in Al Quoz', '<b>yoga</b>', '🎾', "'; drop table", 'سباحة']) {
      const p = pickOut(t)
      expect(p.activity === null || keys.has(p.activity), t).toBe(true)
      expect(p.area === null || (HOME_AREAS as readonly string[]).includes(p.area), t).toBe(true)
    }
  })
  it('takes the first activity she mentions, and the longest name at that spot', () => {
    expect(act('yoga then coffee')).toBe('yoga')
    expect(act('hot yoga at home')).toBe('hotyoga')
    expect(act('Tea for Two episode')).toBe('teafortwo')
  })
  it('matches whole words, whatever the case, accents or punctuation', () => {
    expect(act('PADEL!!')).toBe('padel')
    expect(act('café')).toBe('coffee')
    expect(act('trunk full of groceries')).not.toBe('run')
    expect(act('went for a run')).toBe('run')
  })
  it.each(['ran errands', 'running errands all day', 'running late', 'ran out of milk', 'work call', 'booked a dentist', 'walked out of a meeting'])('is not fooled by "%s"', (t) => {
    expect(act(t)).toBeNull()
  })
  it('knows the areas by their short and everyday names', () => {
    const area = (t: string) => pickOut(t).area
    expect(area('walk on JBR beach')).toBe('Jumeirah Beach Residence (JBR)')
    expect(area('run in the Marina')).toBe('Dubai Marina')
    expect(area('brunch at City Walk')).toBe('Al Wasl / City Walk')
    expect(area('walk in Jumeirah')).toBe('Jumeirah')
    expect(area('yoga at Palm Jumeirah')).toBe('Palm Jumeirah')
    expect(area('ate my greens')).toBeNull()
  })
})

describe('the list itself', () => {
  it('has about 200 activities, each with its own key, phrase and words', () => {
    expect(ACTIVITIES.length).toBeGreaterThanOrEqual(180)
    expect(new Set(ACTIVITIES.map((a) => a.key)).size).toBe(ACTIVITIES.length)
    expect(new Set(ACTIVITIES.map((a) => a.phrase)).size).toBe(ACTIVITIES.length)
    const words = ACTIVITIES.flatMap((a) => a.words)
    expect(words.filter((w, i) => words.indexOf(w) !== i)).toEqual([])
    for (const a of ACTIVITIES) {
      expect(a.key).toMatch(/^[a-z0-9]{1,40}$/) // the column's own check
      for (const w of a.words) expect(pickOut(w).activity, w).toBe(a.key)
    }
  })
  it('links only to activities Bestie really has', () => {
    const slugs = new Set(CATALOGUE_SEED.map((i) => i.slug))
    const linked = ACTIVITIES.flatMap((a) => [...a.slugs])
    expect(linked.length).toBeGreaterThan(30)
    expect(linked.filter((s) => !slugs.has(s))).toEqual([])
  })
  it('links yoga to yoga, and padel to nothing', () => {
    expect(slugsOf('yoga')).toContain('yoga')
    expect(slugsOf('padel')).toEqual([])
    expect(slugsOf(null)).toEqual([])
    expect(slugsOf('gone')).toEqual([])
  })
})
