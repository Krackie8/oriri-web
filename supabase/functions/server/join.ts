/**
 * Join (GLOSSARY.md): a signed-in woman becomes a Member.
 * - She must confirm she is 18+, pick a Home area from the Check-in's list and grant terms.
 * - Two boxes (DEC-029): `terms` (required) and `bestie` ("Make Bestie mine"), which records
 *   BESTIE_PURPOSES together. Marketing is not asked at Join: no row means "not asked yet".
 * - Every Consent is still recorded as its own row, with CONSENT_VERSION and a timestamp. Anything not
 *   exactly `true` is recorded as refused.
 * - A page loaded before the two-box release still sends all six purposes: they are recorded as before,
 *   under LEGACY_CONSENT_VERSION.
 * - After Join she changes `bestie` (CHOICE_PURPOSES: box 2 without `push`, which the morning reminder owns, DEC-038)
 *   or `marketing` with setChoice. bestie.consents is append-only:
 *   the latest row per purpose wins.
 * - Joining twice changes nothing.
 * - Her earlier Free day lead (same email) is marked joined. That is best-effort: it never blocks joining.
 * - If she arrived through an invite link (`ref`, DEC-032), the owner of that active code is credited once.
 *   Her own code, a revoked code, an unknown code or junk credits no one. Also best-effort.
 *
 * No Deno or network code here, so vitest drives it with the in-memory store.
 * The Postgres store lives in index.tsx.
 */

import { normaliseRef, type InviteRow } from './invites.ts'

/** Same list, same order as DUBAI_AREAS in src/app/wellness/content.ts (a test keeps them equal). */
export const HOME_AREAS = [
  'Al Barsha',
  'Al Furjan',
  'Al Quoz',
  'Al Sufouh',
  'Al Wasl / City Walk',
  'Arabian Ranches',
  'Bluewaters',
  'Bur Dubai',
  'Business Bay',
  'DAMAC Hills',
  'Deira',
  'DIFC',
  'Discovery Gardens',
  'Downtown Dubai',
  'Dubai Creek Harbour',
  'Dubai Hills Estate',
  'Dubai Marina',
  'Dubai Silicon Oasis',
  'Dubai South',
  'Dubai Sports City',
  'Emirates Hills',
  'Jumeirah',
  'Jumeirah Beach Residence (JBR)',
  'Jumeirah Lake Towers (JLT)',
  'Jumeirah Village Circle (JVC)',
  'Jumeirah Village Triangle (JVT)',
  'Karama',
  'Meydan',
  'Mirdif',
  'Motor City',
  'Palm Jumeirah',
  'The Greens & The Views',
  'The Springs / Meadows / Lakes',
  'Town Square',
  'Umm Suqeim',
  'Somewhere else',
] as const

export const CONSENT_PURPOSES = ['terms', 'location', 'wellness_signals', 'personalisation', 'push', 'marketing'] as const
export type ConsentPurpose = (typeof CONSENT_PURPOSES)[number]

/** The purposes the "Make Bestie mine" box records, on together or off together. */
export const BESTIE_PURPOSES = ['location', 'wellness_signals', 'personalisation', 'push'] as const satisfies readonly ConsentPurpose[]

/**
 * What the Profile switch "Make Bestie mine" reads and writes after Join: box 2 without `push`.
 * Since DEC-038 the morning reminder owns `push` on its own (server/reminders.ts).
 */
export const CHOICE_PURPOSES = ['location', 'wellness_signals', 'personalisation'] as const satisfies readonly ConsentPurpose[]

/**
 * One version for the whole consent set: change it whenever any consent wording changes, here and in
 * src/app/wellness/join/consents.ts (a test holds them equal).
 */
export const CONSENT_VERSION = '2026-12-25'
/** The wording before this one, still on pages loaded before the release, and after a rollback of the website. */
export const PREVIOUS_CONSENT_VERSION = '2026-11-30'
/** The six-box wording, still accepted from a page loaded before the two-box release. */
export const LEGACY_CONSENT_VERSION = '2026-11-16'

/**
 * The version to record: that of the words her page says it showed. A page that sends none, or one we do not know,
 * may be an old one, so it counts as the previous wording.
 */
export const versionShown = (sent: unknown): string => (sent === CONSENT_VERSION ? CONSENT_VERSION : PREVIOUS_CONSENT_VERSION)

/** What she can change after Join. Null: no answer yet (for marketing, "not asked yet"). */
export interface ConsentChoices {
  bestie: boolean | null
  marketing: boolean | null
}
export type ConsentChoice = keyof ConsentChoices

export interface MemberView {
  city: string
  homeArea: string
  instagram: string | null
}

export interface MemberRow {
  id: string
  city: string
  home_area: string
  instagram_handle: string | null
  adult_confirmed_at: string
}

export interface ConsentRow {
  member_id: string
  purpose: ConsentPurpose
  version: string
  granted: boolean
  recorded_at: string
}

/** The storage port. `createMember` writes the Member and her consents together, or not at all. */
export interface JoinStore {
  getMember(id: string): Promise<MemberRow | null>
  /** Returns false when the Member already existed (nothing written). */
  createMember(member: MemberRow, consents: ConsentRow[]): Promise<boolean>
  markFreeDayLeadJoined(email: string, memberId: string, joinedAt: string): Promise<void>
  /** Her latest row per purpose (purposes she has no row for are left out). */
  latestConsents(memberId: string): Promise<{ purpose: ConsentPurpose; granted: boolean }[]>
  /** Appends rows; never updates or deletes. */
  addConsents(rows: ConsentRow[]): Promise<void>
  /** The Member who owns this code, or null. Active codes only: a revoked code has no owner here. */
  codeOwner(code: string): Promise<string | null>
  /** Credits an invite. Does nothing when she is already credited. */
  addInvite(row: InviteRow): Promise<void>
}

export type SetChoiceOutcome = { outcome: 'saved'; choices: ConsentChoices } | { outcome: 'notJoined' } | { outcome: 'invalid'; message: string }

export type JoinOutcome =
  | { outcome: 'joined'; member: MemberView }
  | { outcome: 'alreadyJoined'; member: MemberView }
  | { outcome: 'invalid'; message: string }

// Instagram: letters, numbers, . and _, up to 30; no dot at either end, no two dots in a row.
const HANDLE = /^(?!\.)(?!.*\.\.)(?!.*\.$)[a-z0-9._]{1,30}$/i

const view = (m: MemberRow): MemberView => ({ city: m.city, homeArea: m.home_area, instagram: m.instagram_handle })

export async function memberOf(store: JoinStore, id: string): Promise<MemberView | null> {
  const m = await store.getMember(id)
  return m ? view(m) : null
}

export async function join(
  store: JoinStore,
  user: { id: string; email?: string | null },
  input: unknown,
  now: Date,
): Promise<JoinOutcome> {
  const existing = await store.getMember(user.id)
  if (existing) return { outcome: 'alreadyJoined', member: view(existing) }

  const body = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
  if (body.adult !== true) return { outcome: 'invalid', message: 'Please confirm you are 18 or older.' }
  const homeArea = body.homeArea
  if (typeof homeArea !== 'string' || !(HOME_AREAS as readonly string[]).includes(homeArea)) {
    return { outcome: 'invalid', message: 'Please pick your home area.' }
  }
  const given = (body.consents && typeof body.consents === 'object' ? body.consents : {}) as Record<string, unknown>
  if (given.terms !== true) return { outcome: 'invalid', message: 'Please accept the terms to join.' }
  const rawHandle = typeof body.instagram === 'string' ? body.instagram.trim().replace(/^@/, '') : ''
  if (rawHandle && !HANDLE.test(rawHandle)) {
    return { outcome: 'invalid', message: 'That Instagram handle does not look right.' }
  }

  const at = now.toISOString()
  const member: MemberRow = {
    id: user.id,
    city: 'dubai',
    home_area: homeArea,
    instagram_handle: rawHandle || null,
    adult_confirmed_at: at,
  }
  const row = (purpose: ConsentPurpose, granted: boolean, version: string): ConsentRow => ({
    member_id: user.id,
    purpose,
    version,
    granted,
    recorded_at: at,
  })
  const shown = versionShown(body.consentVersion)
  // The six-box page sends no `bestie`; it sends each purpose on its own.
  const legacy = !('bestie' in given) && CONSENT_PURPOSES.some((p) => p !== 'terms' && p in given)
  const consents: ConsentRow[] = legacy
    ? CONSENT_PURPOSES.map((p) => row(p, given[p] === true, LEGACY_CONSENT_VERSION))
    : [row('terms', true, shown), ...BESTIE_PURPOSES.map((p) => row(p, given.bestie === true, shown))]

  const created = await store.createMember(member, consents)
  if (!created) {
    // Lost a race with her own second tab: report what is stored.
    const winner = await store.getMember(user.id)
    return { outcome: 'alreadyJoined', member: view(winner ?? member) }
  }

  try {
    const ref = normaliseRef(body.ref)
    const inviter = ref ? await store.codeOwner(ref) : null
    if (ref && inviter && inviter !== user.id) {
      await store.addInvite({ invitee_id: user.id, inviter_id: inviter, code: ref, joined_at: at })
    }
  } catch (e) {
    console.log(`join: could not credit invite for member ${user.id}: ${e}`)
  }

  const email = (user.email ?? '').trim().toLowerCase()
  if (email) {
    try {
      await store.markFreeDayLeadJoined(email, user.id, at)
    } catch (e) {
      console.log(`join: could not mark Free day lead for member ${user.id}: ${e}`)
    }
  }
  return { outcome: 'joined', member: view(member) }
}

const choicesFrom = (latest: { purpose: ConsentPurpose; granted: boolean }[]): ConsentChoices => {
  const by = new Map(latest.map((c) => [c.purpose, c.granted]))
  const three = CHOICE_PURPOSES.map((p) => by.get(p))
  return {
    bestie: three.every((g) => g === undefined) ? null : three.every((g) => g === true),
    marketing: by.get('marketing') ?? null,
  }
}

/** Her two choices, or null before she joins. */
export async function choicesOf(store: JoinStore, memberId: string): Promise<ConsentChoices | null> {
  if (!(await store.getMember(memberId))) return null
  return choicesFrom(await store.latestConsents(memberId))
}

/** She switches "Make Bestie mine" or marketing on or off: new rows, the latest wins. */
export async function setChoice(store: JoinStore, memberId: string, input: unknown, now: Date): Promise<SetChoiceOutcome> {
  const body = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
  if ((body.choice !== 'bestie' && body.choice !== 'marketing') || typeof body.granted !== 'boolean') {
    return { outcome: 'invalid', message: 'That choice is not one you can change here.' }
  }
  if (!(await store.getMember(memberId))) return { outcome: 'notJoined' }
  const at = now.toISOString()
  const purposes: readonly ConsentPurpose[] = body.choice === 'bestie' ? CHOICE_PURPOSES : ['marketing']
  const granted = body.granted
  const version = versionShown(body.consentVersion)
  await store.addConsents(purposes.map((purpose) => ({ member_id: memberId, purpose, version, granted, recorded_at: at })))
  return { outcome: 'saved', choices: choicesFrom(await store.latestConsents(memberId)) }
}

/** In-memory store for tests. */
export function createMemoryJoinStore(
  opts: {
    freeDayLeads?: string[]
    failLeadMark?: boolean
    codes?: { code: string; member_id: string; revoked?: boolean }[]
    failInvite?: boolean
    /** Pass the array of a memory invite store to share it. */
    invites?: InviteRow[]
  } = {},
) {
  const members = new Map<string, MemberRow>()
  const consents: ConsentRow[] = []
  const leads = new Set(opts.freeDayLeads ?? [])
  const joinedLeads: { email: string; memberId: string; joinedAt: string }[] = []
  const invites: InviteRow[] = opts.invites ?? []
  const store: JoinStore & { members: typeof members; consents: typeof consents; joinedLeads: typeof joinedLeads; invites: typeof invites } = {
    members,
    invites,
    consents,
    joinedLeads,
    async getMember(id) {
      return members.get(id) ?? null
    },
    async createMember(m, cs) {
      if (members.has(m.id)) return false
      members.set(m.id, m)
      consents.push(...cs)
      return true
    },
    async markFreeDayLeadJoined(email, memberId, joinedAt) {
      if (opts.failLeadMark) throw new Error('kv down')
      if (leads.has(email)) joinedLeads.push({ email, memberId, joinedAt })
    },
    async latestConsents(memberId) {
      const latest = new Map<ConsentPurpose, boolean>()
      for (const c of consents) if (c.member_id === memberId) latest.set(c.purpose, c.granted) // in order: later rows win
      return [...latest].map(([purpose, granted]) => ({ purpose, granted }))
    },
    async addConsents(rows) {
      consents.push(...rows)
    },
    async codeOwner(code) {
      return (opts.codes ?? []).find((c) => c.code === code && !c.revoked)?.member_id ?? null
    },
    async addInvite(row) {
      if (opts.failInvite) throw new Error('db down')
      if (!invites.some((i) => i.invitee_id === row.invitee_id)) invites.push(row)
    },
  }
  return store
}
