/**
 * The first invite link she arrives through is remembered in this browser for 30 days,
 * and sent with Join so the inviter is credited. A later link never replaces an unexpired one.
 * Storage can be missing or blocked: every function here treats that as "no storage" and never throws.
 */
export const INVITE_REF_KEY = 'wb_invite_ref'
export const INVITE_REF_TTL_MS = 30 * 24 * 60 * 60 * 1000
/** Equal to CODE_PATTERN in supabase/functions/server/invites.ts (a test keeps them equal). */
export const INVITE_REF_PATTERN = /^[abcdefghjkmnpqrstuvwxyz23456789]{10}$/
export const JOIN_INVITE_LINE = 'You’re joining through a friend’s invite. She’ll see that one more woman joined, never who.'

function defaultStorage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

function readStored(storage: Storage, now: number): { code: string; at: number } | null {
  try {
    const raw = storage.getItem(INVITE_REF_KEY)
    if (!raw) return null
    const v = JSON.parse(raw) as { code?: unknown; at?: unknown }
    if (typeof v.code !== 'string' || typeof v.at !== 'number') return null
    if (!INVITE_REF_PATTERN.test(v.code) || now - v.at > INVITE_REF_TTL_MS) return null
    return { code: v.code, at: v.at }
  } catch {
    return null
  }
}

export function captureInviteRef(search?: string, now: number = Date.now(), storage: Storage | null = defaultStorage()): void {
  try {
    if (!storage) return
    const q = search ?? (typeof window === 'undefined' ? '' : window.location.search)
    const code = (new URLSearchParams(q).get('ref') ?? '').trim().toLowerCase()
    if (!INVITE_REF_PATTERN.test(code)) return
    if (readStored(storage, now)) return
    storage.setItem(INVITE_REF_KEY, JSON.stringify({ code, at: now }))
  } catch {
    /* no storage */
  }
}

export function readInviteRef(now: number = Date.now(), storage: Storage | null = defaultStorage()): string | null {
  try {
    return storage ? (readStored(storage, now)?.code ?? null) : null
  } catch {
    return null
  }
}

export function clearInviteRef(storage: Storage | null = defaultStorage()): void {
  try {
    storage?.removeItem(INVITE_REF_KEY)
  } catch {
    /* no storage */
  }
}

/** Drops only the `ref` query parameter (the invite code) from a path or URL; keeps other params, their order and the hash. */
export function withoutInviteRef(urlOrPathWithQuery: string): string {
  const hashAt = urlOrPathWithQuery.indexOf('#')
  const beforeHash = hashAt === -1 ? urlOrPathWithQuery : urlOrPathWithQuery.slice(0, hashAt)
  const hash = hashAt === -1 ? '' : urlOrPathWithQuery.slice(hashAt)
  const qAt = beforeHash.indexOf('?')
  if (qAt === -1) return urlOrPathWithQuery
  const base = beforeHash.slice(0, qAt)
  const kept = beforeHash
    .slice(qAt + 1)
    .split('&')
    .filter((p) => p !== '' && p.split('=')[0] !== 'ref')
  return `${base}${kept.length ? `?${kept.join('&')}` : ''}${hash}`
}
