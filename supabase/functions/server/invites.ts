/**
 * Invite link (GLOSSARY.md): a Member shares a link and Oriri privately counts the women who join through it.
 * - Each Member has at most one active invite code. Her link is `https://www.oriri.me/join?ref=<code>`.
 * - She sees her link and a count of women who joined through it, never who they are.
 * - Resetting revokes her active code and issues a new one. Women already credited stay counted.
 * - Codes are 10 characters from CODE_ALPHABET (no 0, 1, i, l, o), drawn without modulo bias.
 *
 * No Deno or network code here, so vitest drives it with the in-memory store.
 * The Postgres store lives in index.tsx.
 */

export const CODE_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'
export const CODE_PATTERN = /^[abcdefghjkmnpqrstuvwxyz23456789]{10}$/

const CODE_LENGTH = 10
const MAX_TRIES = 3
/** Largest multiple of the alphabet size that fits in a byte: bytes at or above it are dropped. */
const BYTE_LIMIT = 248 // 8 * CODE_ALPHABET.length

const cryptoBytes = (n: number): Uint8Array => crypto.getRandomValues(new Uint8Array(n))

/** A fresh code. Rejection sampling: every letter is equally likely. */
export function newCode(random: (n: number) => Uint8Array = cryptoBytes): string {
  let code = ''
  while (code.length < CODE_LENGTH) {
    for (const byte of random(CODE_LENGTH * 2)) {
      if (byte >= BYTE_LIMIT) continue
      code += CODE_ALPHABET[byte % CODE_ALPHABET.length]
      if (code.length === CODE_LENGTH) break
    }
  }
  return code
}

/** A `ref` from a link, cleaned up. Null unless it looks like a code. */
export function normaliseRef(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const ref = raw.trim().toLowerCase()
  return CODE_PATTERN.test(ref) ? ref : null
}

export const inviteLink = (code: string) => `https://www.oriri.me/join?ref=${code}`

export interface InviteView {
  code: string
  link: string
  joined: number
}

export interface InviteRow {
  invitee_id: string
  inviter_id: string
  code: string
  joined_at: string
}

export interface InviteCodeRow {
  code: string
  member_id: string
  created_at: string
  revoked_at: string | null
}

export interface InviteStore {
  isMember(id: string): Promise<boolean>
  activeCode(memberId: string): Promise<string | null>
  /** Returns false when the code is taken, or she already has an active one. */
  addCode(memberId: string, code: string, at: string): Promise<boolean>
  revokeCodes(memberId: string, at: string): Promise<void>
  /** Women credited to her, under any code (revoked ones included). */
  countJoined(inviterId: string): Promise<number>
}

async function issueCode(store: InviteStore, memberId: string, at: string, make: () => string): Promise<string> {
  for (let i = 0; i < MAX_TRIES; i++) {
    const code = make()
    if (await store.addCode(memberId, code, at)) return code
    // A clash may be her own second tab winning: use that code.
    const active = await store.activeCode(memberId)
    if (active) return active
  }
  throw new Error(`invites: no free code for member ${memberId} after ${MAX_TRIES} tries`)
}

/** Her invite: her active code (made on first ask) and how many women joined through her. Null if she is not a Member. */
export async function inviteOf(store: InviteStore, memberId: string, now: Date, make: () => string = newCode): Promise<InviteView | null> {
  if (!(await store.isMember(memberId))) return null
  const code = (await store.activeCode(memberId)) ?? (await issueCode(store, memberId, now.toISOString(), make))
  return { code, link: inviteLink(code), joined: await store.countJoined(memberId) }
}

/** She asks for a new link: the old code stops working for new Joins, and the women it credited stay counted. */
export async function resetInvite(store: InviteStore, memberId: string, now: Date, make: () => string = newCode): Promise<InviteView | null> {
  if (!(await store.isMember(memberId))) return null
  const at = now.toISOString()
  await store.revokeCodes(memberId, at)
  const code = await issueCode(store, memberId, at, make)
  return { code, link: inviteLink(code), joined: await store.countJoined(memberId) }
}

/** In-memory store for tests. Pass `invites` to share the array with the in-memory Join store. */
export function createMemoryInviteStore(opts: { invites?: InviteRow[] } = {}) {
  const members = new Set<string>()
  const codes: InviteCodeRow[] = []
  const invites: InviteRow[] = opts.invites ?? []
  const store: InviteStore & { members: typeof members; codes: typeof codes; invites: typeof invites } = {
    members,
    codes,
    invites,
    async isMember(id) {
      return members.has(id)
    },
    async activeCode(memberId) {
      return codes.find((c) => c.member_id === memberId && c.revoked_at === null)?.code ?? null
    },
    async addCode(memberId, code, at) {
      if (codes.some((c) => c.code === code)) return false
      if (codes.some((c) => c.member_id === memberId && c.revoked_at === null)) return false
      codes.push({ code, member_id: memberId, created_at: at, revoked_at: null })
      return true
    },
    async revokeCodes(memberId, at) {
      for (const c of codes) if (c.member_id === memberId && c.revoked_at === null) c.revoked_at = at
    },
    async countJoined(inviterId) {
      return invites.filter((i) => i.inviter_id === inviterId).length
    },
  }
  return store
}
