/**
 * "Know a good spot?": a signed-in Member suggests a place for Ren's queue (POST /bestie/suggest).
 *
 * - Only a Member may; three a day each (bestie.intake_add counts them by the Dubai date and answers 'tooMany').
 * - The website is required, https only, and not on a refused host (social pages, link pages, delivery apps, listing
 *   sites). A refused link is a plain 400 and never reaches the queue.
 * - 'queued' and 'duplicate' both answer `thanks`, so a Member never learns what is already in the queue.
 *
 * No Deno or network code here, so vitest drives it with fake deps. index.tsx builds the deps (one SQL statement as
 * service_role). Write failures are thrown and answered 500 by the route.
 */
import { HOME_AREAS } from './join.ts'

/**
 * Hosts a link may not be on. A copy of the admin function's REFUSED_HOSTS (the two deploy separately); a test reads
 * both and keeps them equal.
 */
export const REFUSED_HOSTS: readonly string[] = [
  'instagram.com', 'facebook.com', 'linktr.ee', 'tiktok.com',
  'talabat.com', 'deliveroo.ae', 'careemnow.com', 'noon.com',
  'wa.me', 'google.com', 'goo.gl', 'bit.ly',
  'fresha.com', 'booksy.com', 'treatwell.ae', 'treatwell.com',
  'timeoutdubai.com', 'timeout.com', 'squaremeal.ae', 'michelin.com', 'privilee.ae', 'bookretreats.com', 'beutics.com',
  'mindbodyonline.com', 'getfitdxb.com', 'visitdubai.com', 'dubainight.com', 'zomato.com', 'bookbeauty.com', 'reshape.ae',
  'tripadvisor.com', 'classpass.com', 'careem.com',
  'thewellbeingvoice.com', 'platinumlist.net', 'happening.ae',
]

/** The Home areas (never 'Somewhere else') and 'Dubai (other)'. */
export const SUGGEST_AREAS: readonly string[] = [...HOME_AREAS.filter((a) => a !== 'Somewhere else'), 'Dubai (other)']
export const SUGGEST_PILLARS: readonly string[] = ['move', 'meal', 'mindset', 'meet_up']

export type SuggestAnswer = 'queued' | 'duplicate' | 'tooMany'

export interface SuggestDeps {
  /** True when this signed-in user has joined (has a bestie.members row). */
  isMember(id: string): Promise<boolean>
  /** Runs `select bestie.intake_add('member', by, name, website, area, pillar, null)`. */
  add(a: { by: string; name: string; website: string; area: string; pillar: string }): Promise<SuggestAnswer>
}

export interface SuggestResult { status: 200 | 400 | 401 | 429; body: Record<string, unknown> }

const NAME_MAX = 120
const WEBSITE_MAX = 300

const NEED_NAME = 'Add the place’s name.'
const NEED_HTTPS = 'Add the place’s own website, starting with https://.'
const REFUSED = 'Use the place’s own website, not Instagram, a delivery app or a listing site.'
const PICK_AREA = 'Pick an area.'
const PICK_PILLAR = 'Pick what it is for.'
const UNCLEAR = 'That didn’t come through right. Try again.'
export const TOO_MANY = "That's 3 for today. Thank you! Send more tomorrow."

const bad = (error: string): SuggestResult => ({ status: 400, body: { success: false, error } })

/** A host as admin's trustedLane.hostOf reads it: lower case, scheme and leading www. dropped, up to the first / : ? #. */
const hostOf = (s: string): string | null => /^https?:\/\/(?:www\.)?([^/:?#]+)/.exec(s.toLowerCase())?.[1] ?? null
const hostIn = (host: string, hosts: readonly string[]): boolean => hosts.some((h) => host === h || host.endsWith(`.${h}`))

/**
 * True when a host (lower case, trailing dots dropped) can't be a venue's public site: empty, dotless, localhost (or a
 * .localhost name), or an IP literal (v4 in any form the URL parser accepts, or v6 in brackets). A copy of admin's.
 */
const unusableHost = (host: string): boolean =>
  host === '' || !host.includes('.') || host === 'localhost' || host.endsWith('.localhost')
  || host.startsWith('[') || host.includes(':') || /^[\d.]+$/.test(host) || /^\d+$/.test(host.split('.').pop() ?? '')

/** The link, trimmed and with its scheme in lower case, when it is https with a usable host that is not refused. */
function checkWebsite(v: unknown): { website: string } | { error: string } {
  if (typeof v !== 'string') return { error: NEED_HTTPS }
  // The scheme in lower case (HTTPS://x.ae is https://x.ae), so the database's `like 'https://%'` check holds.
  const s = v.trim().replace(/^[a-z][a-z0-9+.-]*:/i, (m) => m.toLowerCase())
  if (s.length === 0 || s.length > WEBSITE_MAX) return { error: NEED_HTTPS }
  let u: URL
  try { u = new URL(s) } catch { return { error: NEED_HTTPS } }
  if (u.protocol !== 'https:' || u.username || u.password) return { error: NEED_HTTPS }
  // A trailing dot is the same host (https://instagram.com./x). Both readings must be clear: the browser's and the SQL rule's.
  const hosts = [u.hostname, hostOf(s)].map((h) => (h ?? '').toLowerCase().replace(/\.+$/, '').replace(/^www\./, ''))
  if (hosts.some(unusableHost)) return { error: NEED_HTTPS }
  if (hosts.some((h) => hostIn(h, REFUSED_HOSTS))) return { error: REFUSED }
  return { website: s }
}

export async function suggestPlace(deps: SuggestDeps, user: { id: string } | null, body: unknown): Promise<SuggestResult> {
  const unauthorised: SuggestResult = { status: 401, body: { success: false, error: 'Unauthorized' } }
  if (!user || !(await deps.isMember(user.id))) return unauthorised
  if (!body || typeof body !== 'object' || Array.isArray(body)) return bad(UNCLEAR)
  const b = body as Record<string, unknown>

  const name = typeof b.name === 'string' ? b.name.trim() : ''
  if (name === '' || name.length > NAME_MAX) return bad(NEED_NAME)
  const site = checkWebsite(b.website)
  if ('error' in site) return bad(site.error)
  const area = typeof b.area === 'string' ? b.area : ''
  if (!SUGGEST_AREAS.includes(area)) return bad(PICK_AREA)
  const pillar = typeof b.pillar === 'string' ? b.pillar : ''
  if (!SUGGEST_PILLARS.includes(pillar)) return bad(PICK_PILLAR)

  const answer = await deps.add({ by: user.id, name, website: site.website, area, pillar })
  if (answer === 'tooMany') return { status: 429, body: { success: false, error: TOO_MANY } }
  return { status: 200, body: { success: true, result: 'thanks' } }
}
