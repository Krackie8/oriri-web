/**
 * Where a magic link or Google/Apple sign-in sends her back to.
 * Picked from a fixed list, never from whatever origin the page claims, so the
 * site can't be made to mint a sign-in link to someone else's domain.
 * Each of these must also be on Supabase Auth's Redirect URLs allow-list, and the list must accept
 * /join with a query (e.g. `https://www.oriri.me/join**`), because the link can carry `?ref=<invite code>`
 * so a magic link opened in another browser still credits the inviter.
 */
import { INVITE_REF_PATTERN } from './inviteRef'


const ALLOWED_ORIGINS = ['https://www.oriri.me', 'https://oriri.me', 'https://new.oriri.me', 'http://localhost:8443']
const FALLBACK = 'https://www.oriri.me'

export const JOIN_PATH = '/join'

export function joinRedirectUrl(origin: string, ref?: string | null): string {
  const base = `${ALLOWED_ORIGINS.includes(origin) ? origin : FALLBACK}${JOIN_PATH}`
  return ref && INVITE_REF_PATTERN.test(ref) ? `${base}?ref=${ref}` : base
}
