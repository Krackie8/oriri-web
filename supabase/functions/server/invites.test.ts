import { describe, expect, it } from 'vitest'
import { CODE_ALPHABET, CODE_PATTERN, createMemoryInviteStore, inviteLink, inviteOf, newCode, normaliseRef, resetInvite } from './invites'

const NOW = new Date('2026-12-01T08:00:00.000Z')

const storeWithMember = (id = 'm-1') => {
  const store = createMemoryInviteStore()
  store.members.add(id)
  return store
}

const credit = (store: ReturnType<typeof createMemoryInviteStore>, inviterId: string, code: string, invitees: string[]) => {
  for (const invitee_id of invitees) store.invites.push({ invitee_id, inviter_id: inviterId, code, joined_at: NOW.toISOString() })
}

describe('newCode', () => {
  it('is 10 characters, all from the alphabet', () => {
    for (let i = 0; i < 50; i++) {
      const c = newCode()
      expect(c).toHaveLength(10)
      expect([...c].every((ch) => CODE_ALPHABET.includes(ch))).toBe(true)
      expect(c).toMatch(CODE_PATTERN)
    }
  })

  it('drops bytes of 248 or more, so every letter is equally likely', () => {
    const feed = [255, 248, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
    const random = (n: number) => Uint8Array.from(feed.slice(0, n))
    expect(newCode(random)).toBe([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => CODE_ALPHABET[i]).join(''))
  })
})

describe('normaliseRef', () => {
  it('trims and lowercases', () => {
    expect(normaliseRef(' ABCDEFGH23 ')).toBe('abcdefgh23')
  })

  it.each(['', 'abc', '<script>', 'abcdefgh1o', 42, null, undefined])('rejects %j', (raw) => {
    expect(normaliseRef(raw)).toBeNull()
  })
})

describe('inviteOf', () => {
  it('is null for someone who is not a Member', async () => {
    const store = createMemoryInviteStore()
    expect(await inviteOf(store, 'nobody', NOW)).toBeNull()
    expect(store.codes).toHaveLength(0)
  })

  it('makes her first code, then returns the same one with her count', async () => {
    const store = storeWithMember()
    const first = await inviteOf(store, 'm-1', NOW)
    expect(first).toEqual({ code: first!.code, link: `https://www.oriri.me/join?ref=${first!.code}`, joined: 0 })
    expect(first!.code).toMatch(CODE_PATTERN)
    expect(inviteLink(first!.code)).toBe(first!.link)
    const second = await inviteOf(store, 'm-1', NOW)
    expect(second).toEqual(first)
    expect(store.codes).toHaveLength(1)
  })

  it('retries when a made code clashes, up to three tries', async () => {
    const store = storeWithMember()
    store.members.add('m-2')
    const taken = (await inviteOf(store, 'm-2', NOW, () => 'aaaaaaaaaa'))!.code
    const made = ['aaaaaaaaaa', taken, 'bbbbbbbbbb']
    const r = await inviteOf(store, 'm-1', NOW, () => made.shift()!)
    expect(r?.code).toBe('bbbbbbbbbb')
  })

  it('gives up with an error after three clashes', async () => {
    const store = storeWithMember()
    store.members.add('m-2')
    await inviteOf(store, 'm-2', NOW, () => 'aaaaaaaaaa')
    await expect(inviteOf(store, 'm-1', NOW, () => 'aaaaaaaaaa')).rejects.toThrow()
  })
})

describe('resetInvite', () => {
  it('is null for someone who is not a Member', async () => {
    expect(await resetInvite(createMemoryInviteStore(), 'nobody', NOW)).toBeNull()
  })

  it('revokes the old code and issues a different one', async () => {
    const store = storeWithMember()
    const before = (await inviteOf(store, 'm-1', NOW))!
    const after = (await resetInvite(store, 'm-1', NOW))!
    expect(after.code).not.toBe(before.code)
    expect(await store.activeCode('m-1')).toBe(after.code)
    expect(store.codes.find((c) => c.code === before.code)?.revoked_at).toBe(NOW.toISOString())
  })

  it('keeps the women already credited under the old code', async () => {
    const store = storeWithMember()
    const before = (await inviteOf(store, 'm-1', NOW))!
    credit(store, 'm-1', before.code, ['w-1', 'w-2'])
    expect((await resetInvite(store, 'm-1', NOW))!.joined).toBe(2)
  })
})
