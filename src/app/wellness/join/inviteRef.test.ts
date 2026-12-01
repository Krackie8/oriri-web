import { describe, expect, it } from 'vitest'
import { CODE_PATTERN } from '../../../../supabase/functions/server/invites'
import { INVITE_REF_PATTERN, INVITE_REF_TTL_MS, JOIN_INVITE_LINE, captureInviteRef, clearInviteRef, readInviteRef } from './inviteRef'

const memory = (): Storage => {
  const m = new Map<string, string>()
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  } as unknown as Storage
}
const broken = new Proxy({}, { get: () => () => { throw new Error('denied') } }) as unknown as Storage
const T0 = 1_000_000

describe('the invite ref the browser remembers', () => {
  it('keeps the same pattern as the server', () => {
    expect(INVITE_REF_PATTERN.source).toBe(CODE_PATTERN.source)
  })

  it('stores a valid ref, lowercased', () => {
    const s = memory()
    captureInviteRef('?ref=ABCDEFGH23', T0, s)
    expect(readInviteRef(T0, s)).toBe('abcdefgh23')
  })

  it('keeps the first ref when a second arrives', () => {
    const s = memory()
    captureInviteRef('?ref=abcdefgh23', T0, s)
    captureInviteRef('?ref=zzzzzzzzz2', T0 + 1, s)
    expect(readInviteRef(T0 + 2, s)).toBe('abcdefgh23')
  })

  it('forgets the first after 30 days and then takes a new one', () => {
    const s = memory()
    captureInviteRef('?ref=abcdefgh23', T0, s)
    expect(readInviteRef(T0 + INVITE_REF_TTL_MS, s)).toBe('abcdefgh23')
    expect(readInviteRef(T0 + INVITE_REF_TTL_MS + 1, s)).toBeNull()
    captureInviteRef('?ref=zzzzzzzzz2', T0 + INVITE_REF_TTL_MS + 1, s)
    expect(readInviteRef(T0 + INVITE_REF_TTL_MS + 2, s)).toBe('zzzzzzzzz2')
  })

  it('stores nothing for junk or an empty ref', () => {
    const s = memory()
    captureInviteRef('?ref=<script>', T0, s)
    captureInviteRef('?ref=', T0, s)
    captureInviteRef('', T0, s)
    expect(readInviteRef(T0, s)).toBeNull()
  })

  it('never throws when storage is unavailable', () => {
    expect(() => captureInviteRef('?ref=abcdefgh23', T0, broken)).not.toThrow()
    expect(readInviteRef(T0, broken)).toBeNull()
    expect(() => clearInviteRef(broken)).not.toThrow()
    expect(() => captureInviteRef('?ref=abcdefgh23', T0, null)).not.toThrow()
    expect(readInviteRef(T0, null)).toBeNull()
  })

  it('clears', () => {
    const s = memory()
    captureInviteRef('?ref=abcdefgh23', T0, s)
    clearInviteRef(s)
    expect(readInviteRef(T0, s)).toBeNull()
  })

  it('has the signed-off Join line', () => {
    expect(JOIN_INVITE_LINE).toBe('You’re joining through a friend’s invite. She’ll see that one more woman joined, never who.')
  })
})
