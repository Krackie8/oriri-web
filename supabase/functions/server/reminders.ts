/**
 * The morning reminder (DEC-038): she says yes on a browser, and that browser gets the 07:30 Dubai push.
 * - Yes saves the browser's push subscription and records `push = true`, on its own, whatever Join's box 2 said.
 * - Off removes the browser (or all of hers, with no endpoint). `push = false` is recorded only once none
 *   of her browsers is left, so switching off one phone doesn't silence the other.
 * - A browser that signs in as another Member moves to her: the endpoint is unique.
 *
 * No Deno or network code here, so vitest drives it with the in-memory store.
 * The Postgres store lives in index.tsx (its SQL is replayed in supabase/tests/push_store.test.sql).
 */
import { versionShown } from './join.ts'

export interface SubscriptionRow {
  member_id: string
  endpoint: string
  p256dh: string
  auth: string
}

export interface ReminderStore {
  isMember(memberId: string): Promise<boolean>
  /** Insert, or move an existing endpoint to this Member with the new keys. */
  saveSubscription(row: SubscriptionRow): Promise<void>
  /** Her browsers with this endpoint (or all of hers, when null) are removed. Returns how many of hers remain. */
  removeSubscriptions(memberId: string, endpoint: string | null): Promise<number>
  addPushConsent(memberId: string, granted: boolean, version: string, at: string): Promise<void>
}

export type ReminderOutcome = { outcome: 'on' } | { outcome: 'off' } | { outcome: 'notJoined' } | { outcome: 'invalid'; message: string }

const MAX_ENDPOINT = 1000
const MAX_KEY = 200

const text = (v: unknown, max: number): string | null => (typeof v === 'string' && v.length > 0 && v.length <= max ? v : null)

function endpointOf(v: unknown): string | null {
  const s = text(v, MAX_ENDPOINT)
  if (!s) return null
  try {
    return new URL(s).protocol === 'https:' ? s : null
  } catch {
    return null
  }
}

export async function startReminders(store: ReminderStore, memberId: string, input: unknown, now: Date): Promise<ReminderOutcome> {
  const body = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
  const sub = (body.subscription && typeof body.subscription === 'object' ? body.subscription : {}) as Record<string, unknown>
  const keys = (sub.keys && typeof sub.keys === 'object' ? sub.keys : {}) as Record<string, unknown>
  const endpoint = endpointOf(sub.endpoint)
  const p256dh = text(keys.p256dh, MAX_KEY)
  const auth = text(keys.auth, MAX_KEY)
  if (!endpoint || !p256dh || !auth) return { outcome: 'invalid', message: 'This browser could not turn on reminders.' }
  if (!(await store.isMember(memberId))) return { outcome: 'notJoined' }
  await store.saveSubscription({ member_id: memberId, endpoint, p256dh, auth })
  await store.addPushConsent(memberId, true, versionShown(body.consentVersion), now.toISOString())
  return { outcome: 'on' }
}

export async function stopReminders(store: ReminderStore, memberId: string, input: unknown, now: Date): Promise<ReminderOutcome> {
  const body = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
  if (!(await store.isMember(memberId))) return { outcome: 'notJoined' }
  const endpoint = body.endpoint === undefined || body.endpoint === null ? null : endpointOf(body.endpoint)
  if (body.endpoint !== undefined && body.endpoint !== null && !endpoint) return { outcome: 'invalid', message: 'That is not a reminder on this browser.' }
  const left = await store.removeSubscriptions(memberId, endpoint)
  if (left === 0) await store.addPushConsent(memberId, false, versionShown(body.consentVersion), now.toISOString())
  return { outcome: 'off' }
}

/** In-memory store for tests. */
export function createMemoryReminderStore(memberIds: string[]) {
  const members = new Set(memberIds)
  const subscriptions: SubscriptionRow[] = []
  const consents: { member_id: string; purpose: 'push'; granted: boolean; recorded_at: string; version: string }[] = []
  const store: ReminderStore & { subscriptions: typeof subscriptions; consents: typeof consents } = {
    subscriptions,
    consents,
    async isMember(id) {
      return members.has(id)
    },
    async saveSubscription(row) {
      const i = subscriptions.findIndex((s) => s.endpoint === row.endpoint)
      if (i >= 0) subscriptions.splice(i, 1, row)
      else subscriptions.push(row)
    },
    async removeSubscriptions(memberId, endpoint) {
      for (let i = subscriptions.length - 1; i >= 0; i--) {
        const s = subscriptions[i]
        if (s.member_id === memberId && (endpoint === null || s.endpoint === endpoint)) subscriptions.splice(i, 1)
      }
      return subscriptions.filter((s) => s.member_id === memberId).length
    },
    async addPushConsent(memberId, granted, version, at) {
      consents.push({ member_id: memberId, purpose: 'push', granted, recorded_at: at, version })
    },
  }
  return store
}
