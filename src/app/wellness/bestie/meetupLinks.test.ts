import { describe, it, expect } from 'vitest'
import { MEETUPS_PATH, eventSharePath, meetupForward } from './meetupLinks'

describe('meetup links', () => {
  it('point at the Stepsisters section on Home', () => expect(MEETUPS_PATH).toBe('/#stepsisters'))
  it('share one event on Home, encoded', () => expect(eventSharePath('a b')).toBe('/?event=a%20b#stepsisters'))
})

describe('meetupForward', () => {
  it('sends old meetup links to Home', () => {
    expect(meetupForward('', '#stepsisters')).toBe('/#stepsisters')
    expect(meetupForward('?event=e1', '#stepsisters')).toBe('/?event=e1#stepsisters')
    expect(meetupForward('?event=e1', '')).toBe('/?event=e1#stepsisters')
  })
  it('leaves the planner alone', () => {
    expect(meetupForward('', '')).toBeNull()
    expect(meetupForward('?utm_source=x', '')).toBeNull()
  })
})
