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
  it.each(['tracked my cycle', 'trouble breathing, went to clinic', 'depressive episode, rested', 'course of antibiotics', 'drew blood', 'a series of tests',
    'froze my eggs', 'teeth cleaning', 'full body scan', 'worked on my mobility after surgery', 'prayed', 'read Quran'])('takes nothing from "%s"', (t) => {
    expect(['cycle', 'breathwork', 'series', 'onlinecourse', 'draw', 'eggs', 'clean', 'bodyscan', 'stretch', 'pray', 'quran']).not.toContain(act(t))
  })
  it('missing or watching something is not doing it', () => {
    for (const t of ['missed the gym', 'cancelled yoga', 'skipped lunch', 'watched tennis on tv']) expect(act(t), t).toBeNull()
    expect(act('watched the sunset')).toBe('sunset')
    expect(act('watched a movie')).toBe('film')
  })
  it('a place counts only when she names nothing she did there', () => {
    expect(act('Safa Park run')).toBe('run')
    expect(act('beach yoga')).toBe('yoga')
    expect(act('mall lunch')).toBe('lunch')
    expect(act('afternoon at the beach')).toBe('beach')
  })
  it('the first thing she did wins, whatever came after', () => {
    for (const [t, key] of [['Workout, then lunch', 'gym'], ['Gym then coffee with Sara', 'gym'], ['Shopping then dinner', 'shopping'], ['Played padel, watched the sunset', 'padel'],
      ['Padel, skipped lunch', 'padel'], ['missed the gym but went for a walk', 'walk'], ['watched tennis and played padel', 'padel'], ['beach, then yoga', 'yoga']]) expect(act(t), t).toBe(key)
  })
  it.each(['ran a fever', 'ran a temperature', 'got my teeth cleaned', 'laser hair removal'])('health again: nothing from "%s"', (t) => expect(act(t)).toBeNull())
  it('is not fooled by days and names', () => {
    expect(act('Boxing Day brunch')).toBe('brunch')
    expect(act('ran a bath')).toBe('bath')
    expect(act('ran a meeting')).toBeNull()
    expect(pickOut('Met Marina for coffee').area).toBeNull()
    expect(pickOut('Enjoyed the views on my walk').area).toBeNull()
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
    expect(ACTIVITIES.length).toBeGreaterThanOrEqual(170)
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
