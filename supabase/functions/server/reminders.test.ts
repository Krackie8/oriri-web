import { describe, expect, it } from 'vitest'
import { createMemoryReminderStore, startReminders, stopReminders } from './reminders'

const SUB = { endpoint: 'https://push.example.test/abc', keys: { p256dh: 'BPkey', auth: 'authkey' } }
const NOW = new Date('2026-12-03T04:00:00Z')

describe('startReminders', () => {
  it('saves this browser and records push = true', async () => {
    const store = createMemoryReminderStore(['m1'])
    expect(await startReminders(store, 'm1', { subscription: SUB }, NOW)).toEqual({ outcome: 'on' })
    expect(store.subscriptions).toEqual([{ member_id: 'm1', endpoint: SUB.endpoint, p256dh: 'BPkey', auth: 'authkey' }])
    expect(store.consents).toEqual([{ member_id: 'm1', purpose: 'push', granted: true, recorded_at: NOW.toISOString(), version: '2026-11-30' }])
  })
  it('saving the same browser twice keeps one row', async () => {
    const store = createMemoryReminderStore(['m1'])
    await startReminders(store, 'm1', { subscription: SUB }, NOW)
    await startReminders(store, 'm1', { subscription: SUB }, NOW)
    expect(store.subscriptions).toHaveLength(1)
  })
  it('a browser that signs in as another Member moves to her', async () => {
    const store = createMemoryReminderStore(['m1', 'm2'])
    await startReminders(store, 'm1', { subscription: SUB }, NOW)
    await startReminders(store, 'm2', { subscription: SUB }, NOW)
    expect(store.subscriptions.map((s) => s.member_id)).toEqual(['m2'])
  })
  it('records the words she was shown, on and off', async () => {
    const store = createMemoryReminderStore(['m1'])
    await startReminders(store, 'm1', { subscription: SUB, consentVersion: '2026-12-25' }, NOW)
    await stopReminders(store, 'm1', { consentVersion: '2026-12-25' }, NOW)
    await startReminders(store, 'm1', { subscription: SUB, consentVersion: 'made up' }, NOW)
    await stopReminders(store, 'm1', {}, NOW)
    expect(store.consents.map((c) => [c.granted, c.version])).toEqual([[true, '2026-12-25'], [false, '2026-12-25'], [true, '2026-11-30'], [false, '2026-11-30']])
  })
  it('refuses a non-Member', async () => {
    const store = createMemoryReminderStore([])
    expect(await startReminders(store, 'x', { subscription: SUB }, NOW)).toEqual({ outcome: 'notJoined' })
    expect(store.consents).toEqual([])
  })
  it.each([
    ['no subscription', {}],
    ['an http endpoint', { subscription: { ...SUB, endpoint: 'http://push.example.test/abc' } }],
    ['missing keys', { subscription: { endpoint: SUB.endpoint } }],
    ['an overlong endpoint', { subscription: { ...SUB, endpoint: `https://x.test/${'a'.repeat(2000)}` } }],
    ['an overlong key', { subscription: { ...SUB, keys: { p256dh: 'a'.repeat(300), auth: 'b' } } }],
  ])('refuses %s', async (_n, body) => {
    const store = createMemoryReminderStore(['m1'])
    expect((await startReminders(store, 'm1', body, NOW)).outcome).toBe('invalid')
    expect(store.subscriptions).toEqual([])
  })
})

describe('stopReminders', () => {
  it('removes this browser and records push = false when none is left', async () => {
    const store = createMemoryReminderStore(['m1'])
    await startReminders(store, 'm1', { subscription: SUB }, NOW)
    expect(await stopReminders(store, 'm1', { endpoint: SUB.endpoint }, NOW)).toEqual({ outcome: 'off' })
    expect(store.subscriptions).toEqual([])
    expect(store.consents.at(-1)).toEqual({ member_id: 'm1', purpose: 'push', granted: false, recorded_at: NOW.toISOString(), version: '2026-11-30' })
  })
  it('keeps push = true while another of her browsers still has reminders on', async () => {
    const store = createMemoryReminderStore(['m1'])
    await startReminders(store, 'm1', { subscription: SUB }, NOW)
    await startReminders(store, 'm1', { subscription: { ...SUB, endpoint: 'https://push.example.test/other' } }, NOW)
    await stopReminders(store, 'm1', { endpoint: SUB.endpoint }, NOW)
    expect(store.subscriptions).toHaveLength(1)
    expect(store.consents.filter((c) => !c.granted)).toEqual([])
  })
  it('never removes another Member\'s browser', async () => {
    const store = createMemoryReminderStore(['m1', 'm2'])
    await startReminders(store, 'm2', { subscription: SUB }, NOW)
    await stopReminders(store, 'm1', { endpoint: SUB.endpoint }, NOW)
    expect(store.subscriptions.map((s) => s.member_id)).toEqual(['m2'])
  })
  it('with no endpoint, switches off every browser of hers', async () => {
    const store = createMemoryReminderStore(['m1'])
    await startReminders(store, 'm1', { subscription: SUB }, NOW)
    await startReminders(store, 'm1', { subscription: { ...SUB, endpoint: 'https://push.example.test/other' } }, NOW)
    expect(await stopReminders(store, 'm1', {}, NOW)).toEqual({ outcome: 'off' })
    expect(store.subscriptions).toEqual([])
    expect(store.consents.at(-1)?.granted).toBe(false)
  })
  it('refuses a non-Member', async () => {
    expect(await stopReminders(createMemoryReminderStore([]), 'x', {}, NOW)).toEqual({ outcome: 'notJoined' })
  })
})
