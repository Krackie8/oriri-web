import { describe, expect, it } from 'vitest'
import { DUBAI_AREAS } from '../../wellness/content'
import { ADD_COPY, areaOptions, intakeAnswer, liveMode, removedLine, routeWord, slugName, stateWord } from './intake'

describe('removedLine', () => {
  it('says how many of the trusted places she took out', () => {
    expect(removedLine(2, 10)).toBe('removed 2 of the last 10')
    expect(removedLine(0, 0)).toBe('removed 0 of the last 0')
  })
})

describe('slugName', () => {
  it("shows the activity's name, not its slug", () => {
    expect(slugName({ slug: 'hotclass', title: 'Hot class' })).toBe('Hot class')
    expect(slugName({ slug: 'spaday', title: ' Spa day ' })).toBe('Spa day')
  })
  it('falls back to the slug when the name is missing or blank', () => {
    expect(slugName({ slug: 'spaday', title: null })).toBe('spaday')
    expect(slugName({ slug: 'spaday', title: '  ' })).toBe('spaday')
  })
})

describe('areaOptions', () => {
  it('lists every Home area plus Dubai (other), and never Somewhere else', () => {
    const a = areaOptions()
    for (const h of DUBAI_AREAS.filter((x) => x !== 'Somewhere else')) expect(a).toContain(h)
    expect(a[a.length - 1]).toBe('Dubai (other)')
    expect(a).not.toContain('Somewhere else')
    expect(a.length).toBe(DUBAI_AREAS.length) // one out, one in
  })
})

describe('liveMode', () => {
  it('asks Google only for a Google place', () => {
    expect(liveMode({ source: 'manual' })).toBe('notOnGoogle')
    expect(liveMode({ source: 'overture' })).toBe('notOnGoogle')
    expect(liveMode({ source: 'google' })).toBe('google')
  })
})

describe('intakeAnswer', () => {
  it('words the two answers', () => {
    expect(intakeAnswer('queued')).toBe(ADD_COPY.queued)
    expect(intakeAnswer('duplicate')).toBe('We already have that one.')
  })
})

describe('words for the queue', () => {
  it('names the routes and states plainly', () => {
    expect(routeWord('ren')).toBe('You')
    expect(routeWord('member')).toBe('A Member')
    expect(stateWord('queued')).toBe('Waiting for tomorrow morning')
  })
})
