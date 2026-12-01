import { describe, expect, it } from 'vitest'
import { signInPathFor } from './signInPath'

describe('signInPathFor: where the old app sends someone who needs to sign in', () => {
  it('sends the team to the Admin sign-in link from any /admin page', () => {
    expect(signInPathFor('/admin/legacy')).toBe('/admin')
    expect(signInPathFor('/admin/dashboard')).toBe('/admin')
  })

  it('sends everyone else to Join, which signs in with an email link or Google', () => {
    expect(signInPathFor('/settings')).toBe('/join')
    expect(signInPathFor('/episode/12')).toBe('/join')
    expect(signInPathFor('/administer')).toBe('/join')
  })
})
