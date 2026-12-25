import { CONSENT_VERSION } from '../join/consents'
import { describe, expect, it } from 'vitest'
import { createFunctionClient, type FunctionClientEnv } from './client'
import { createFakeTransport, type FakeHandler } from './fakeTransport'
import type { JoinInput } from './member'

const env = {
  storage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
  attribution: () => ({}),
  sourceLabel: () => '',
  localDay: () => '2026-11-16',
  pageUrl: () => 'https://www.oriri.me/join',
  now: () => new Date('2026-11-16T08:00:00.000Z'),
} as unknown as FunctionClientEnv

const input: JoinInput = {
  adult: true,
  homeArea: 'Dubai Marina',
  instagram: '@ren',
  consents: { terms: true, bestie: true },
}
const member = { city: 'dubai', homeArea: 'Dubai Marina', instagram: 'ren' }

const client = (routes: Record<string, FakeHandler>, token = 'user-token') => {
  const fake = createFakeTransport(routes)
  return { fake, fc: createFunctionClient({ transport: fake, getToken: async () => token, env }) }
}
const reply =
  (status: number, json: unknown): FakeHandler =>
  () => ({ status, json })

describe('member.join', () => {
  it('sends her answers to the edge function with her own token, never to the database', async () => {
    const { fc, fake } = client({ 'POST /bestie/join': reply(200, { success: true, outcome: 'joined', member }) })
    await fc.member.join(input)
    expect(fake.calls).toEqual([{ method: 'POST', path: '/bestie/join', body: { ...input, consentVersion: CONSENT_VERSION }, form: undefined, token: 'user-token' }])
  })

  it('joined: returns her Member', async () => {
    const { fc } = client({ 'POST /bestie/join': reply(200, { success: true, outcome: 'joined', member }) })
    expect(await fc.member.join(input)).toEqual({ ok: true, data: { outcome: 'joined', member } })
  })

  it('alreadyJoined: returns the Member already stored', async () => {
    const { fc } = client({ 'POST /bestie/join': reply(200, { success: true, outcome: 'alreadyJoined', member }) })
    expect(await fc.member.join(input)).toEqual({ ok: true, data: { outcome: 'alreadyJoined', member } })
  })

  it('invalid: passes on what to fix', async () => {
    const { fc } = client({ 'POST /bestie/join': reply(400, { success: false, error: 'Please pick your home area.' }) })
    expect(await fc.member.join(input)).toEqual({ ok: true, data: { outcome: 'invalid', message: 'Please pick your home area.' } })
  })

  it('signedOut: her session is missing or expired', async () => {
    const { fc } = client({ 'POST /bestie/join': reply(401, { success: false, error: 'Unauthorized' }) })
    expect(await fc.member.join(input)).toEqual({ ok: true, data: { outcome: 'signedOut' } })
  })

  it('anything else is an error she can retry', async () => {
    const { fc } = client({ 'POST /bestie/join': () => 'unreachable' })
    const r = await fc.member.join(input)
    expect(r.ok).toBe(false)
  })
})

describe('member.me', () => {
  it('is null before she joins', async () => {
    const { fc } = client({ 'GET /bestie/member': reply(200, { success: true, member: null }) })
    expect(await fc.member.me()).toEqual({ ok: true, data: { outcome: 'notJoined' } })
  })

  it('is her Member after she joins', async () => {
    const { fc } = client({ 'GET /bestie/member': reply(200, { success: true, member }) })
    expect(await fc.member.me()).toEqual({ ok: true, data: { outcome: 'member', member } })
  })

  it('signedOut when there is no session', async () => {
    const { fc } = client({ 'GET /bestie/member': reply(401, { success: false, error: 'Unauthorized' }) })
    expect(await fc.member.me()).toEqual({ ok: true, data: { outcome: 'signedOut' } })
  })
})

describe('member consent choices (DEC-029)', () => {
  const choices = { bestie: true, marketing: null }

  it('reads her two choices; marketing null means not asked yet', async () => {
    const { fc } = client({ 'GET /bestie/consents': reply(200, { success: true, choices }) })
    expect(await fc.member.choices()).toEqual({ ok: true, data: { outcome: 'choices', choices } })
  })

  it('notJoined before she joins, signedOut without a session', async () => {
    expect(await client({ 'GET /bestie/consents': reply(200, { success: true, choices: null }) }).fc.member.choices()).toEqual({ ok: true, data: { outcome: 'notJoined' } })
    expect(await client({ 'GET /bestie/consents': reply(401, { success: false, error: 'Unauthorized' }) }).fc.member.choices()).toEqual({ ok: true, data: { outcome: 'signedOut' } })
  })

  it('sends one change with her own token and returns the saved choices', async () => {
    const saved = { bestie: true, marketing: true }
    const { fc, fake } = client({ 'POST /bestie/consents': reply(200, { success: true, choices: saved }) })
    expect(await fc.member.setChoice('marketing', true)).toEqual({ ok: true, data: { outcome: 'choices', choices: saved } })
    expect(fake.calls).toEqual([{ method: 'POST', path: '/bestie/consents', body: { choice: 'marketing', granted: true, consentVersion: CONSENT_VERSION }, form: undefined, token: 'user-token' }])
  })

  it('a refused change is an error, not a saved choice', async () => {
    const { fc } = client({ 'POST /bestie/consents': reply(500, { success: false, error: 'Could not save your choice. Please try again.' }) })
    expect((await fc.member.setChoice('bestie', false)).ok).toBe(false)
  })
})

describe('member reminders', () => {
  const sub = { endpoint: 'https://push.example.test/abc', keys: { p256dh: 'p', auth: 'a' } }
  it('reminderKey returns the public key', async () => {
    const { fc } = client({ 'GET /push/vapid-public-key': reply(200, { success: true, key: 'BKEY' }) })
    expect(await fc.member.reminderKey()).toEqual({ ok: true, data: 'BKEY' })
  })
  it('reminderKey without a key is an error', async () => {
    const { fc } = client({ 'GET /push/vapid-public-key': reply(200, { success: false, key: '' }) })
    expect((await fc.member.reminderKey()).ok).toBe(false)
  })
  it('remindersOn sends the subscription with her token', async () => {
    const { fc, fake } = client({ 'POST /bestie/reminders': reply(200, { success: true, reminders: 'on' }) })
    expect(await fc.member.remindersOn(sub)).toEqual({ ok: true, data: { outcome: 'on' } })
    expect(fake.calls[0]).toMatchObject({ method: 'POST', path: '/bestie/reminders', body: { subscription: sub, consentVersion: CONSENT_VERSION }, token: 'user-token' })
  })
  it('remindersOn for a non-Member says so', async () => {
    const { fc } = client({ 'POST /bestie/reminders': reply(404, { success: false, error: 'Join Oriri first.' }) })
    expect(await fc.member.remindersOn(sub)).toEqual({ ok: true, data: { outcome: 'notJoined' } })
  })
  it('remindersOff sends this browser endpoint, or nothing for all of hers', async () => {
    const { fc, fake } = client({ 'POST /bestie/reminders/off': reply(200, { success: true, reminders: 'off' }) })
    expect(await fc.member.remindersOff(sub.endpoint)).toEqual({ ok: true, data: { outcome: 'off' } })
    await fc.member.remindersOff()
    expect(fake.calls.map((c) => c.body)).toEqual([{ endpoint: sub.endpoint, consentVersion: CONSENT_VERSION }, { consentVersion: CONSENT_VERSION }])
  })
})

describe('member invite', () => {
  const invite = { code: 'abcdefgh23', link: 'https://www.oriri.me/bestie?ref=abcdefgh23', joined: 2 }

  it('join sends ref in the body', async () => {
    const { fc, fake } = client({ 'POST /bestie/join': reply(200, { success: true, outcome: 'joined', member }) })
    await fc.member.join({ ...input, ref: 'abcdefgh23' })
    expect(fake.calls[0].body).toEqual({ ...input, ref: 'abcdefgh23', consentVersion: CONSENT_VERSION })
  })

  it('invite() GETs /bestie/invite', async () => {
    const { fc, fake } = client({ 'GET /bestie/invite': reply(200, { success: true, invite }) })
    expect(await fc.member.invite()).toEqual({ ok: true, data: invite })
    expect(fake.calls[0]).toMatchObject({ method: 'GET', path: '/bestie/invite', token: 'user-token' })
  })

  it('resetInvite() POSTs /bestie/invite/reset', async () => {
    const { fc, fake } = client({ 'POST /bestie/invite/reset': reply(200, { success: true, invite }) })
    expect(await fc.member.resetInvite()).toEqual({ ok: true, data: invite })
    expect(fake.calls[0]).toMatchObject({ method: 'POST', path: '/bestie/invite/reset' })
  })
})
