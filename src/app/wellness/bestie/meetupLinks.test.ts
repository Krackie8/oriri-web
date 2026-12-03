import { describe, it, expect } from 'vitest'
import { MEETUPS_PATH, eventSharePath } from './meetupLinks'

describe('meetup links', () => {
  it('point at the Stepsisters section on Home', () => expect(MEETUPS_PATH).toBe('/#stepsisters'))
  it('share one event on Home, encoded', () => expect(eventSharePath('a b')).toBe('/?event=a%20b#stepsisters'))
})
