/**
 * The sweep's listing-source keys and hosts, in one place for the door. Deno-free so vitest can import it.
 *
 * - SOURCE_KEYS: the keys a finish call's `sources` object may use. The same keys as SOURCE_NAMES in
 *   src/app/admin/catalogueView.ts (a vitest test holds the two together).
 * - ENABLED_SOURCE_HOSTS: the listing sites whose terms and robots.txt were read and allow automated reading
 *   (docs/sweep/sources.md, verdict `enabled`). A find whose sourceUrl host is not on this list is refused.
 * - SHARED_HOSTS: hosts many venues share (social pages, link pages, booking sites, the listing sites). A website on
 *   one of them says nothing about which venue it is, so the known check never matches on it.
 */

export const SOURCE_KEYS: readonly string[] = [
  'timeout', 'squaremeal', 'michelin', 'fresha', 'bookbeauty', 'privilee', 'bookretreats', 'wellbeingvoice', 'beutics', 'mindbody',
  'bodify', 'reshape', 'getfit', 'platinumlist', 'visitdubai', 'happening', 'dubainight', 'zomato', 'spoonacular', 'podcastindex', 'youtube',
  // The intake queue's routes: the Overture import, Ren's links and Member suggestions.
  'overture', 'ren', 'member',
]

/** Keyed as in SOURCE_KEYS. Add a key here only after its row in sources.md says `enabled`. */
export const ENABLED_SOURCE_HOSTS: Record<string, string[]> = {
  wellbeingvoice: ['thewellbeingvoice.com'],
  // Events. Both enabled 2026-11-30: Platinumlist's only terms (the customer terms) say nothing on automated reading,
  // and Happening.ae publishes no terms at all (ruled in by Khairul). Platinumlist: first list page only (robots blocks page=).
  platinumlist: ['platinumlist.net'],
  happening: ['happening.ae'],
}

export const SHARED_HOSTS: readonly string[] = [
  'instagram.com', 'facebook.com', 'linktr.ee', 'tiktok.com', 'wa.me', 'google.com', 'goo.gl', 'bit.ly',
  'fresha.com', 'booksy.com', 'treatwell.ae', 'treatwell.com',
  // The listing sites in docs/sweep/sources.md that are not a venue's own site (every one but Bodify, a single gym),
  // most of whose terms forbid us, and the common aggregators. Never a venue's own website.
  'timeoutdubai.com', 'timeout.com', 'squaremeal.ae', 'michelin.com', 'privilee.ae', 'bookretreats.com', 'beutics.com',
  'mindbodyonline.com', 'getfitdxb.com', 'visitdubai.com', 'dubainight.com', 'zomato.com', 'bookbeauty.com', 'reshape.ae',
  'tripadvisor.com', 'classpass.com', 'careem.com',
  ...Object.values(ENABLED_SOURCE_HOSTS).flat(),
]

/** True when the host is one of the hosts or a subdomain of one. */
export const hostIn = (host: string, hosts: readonly string[]): boolean => hosts.some((h) => host === h || host.endsWith(`.${h}`))

/** True when the link's host (minus a leading www.) is an enabled host or a subdomain of one. */
export function sourceEnabled(url: string): boolean {
  let host: string
  try {
    host = new URL(url).hostname.toLowerCase().replace(/^www\./, '')
  } catch {
    return false
  }
  return hostIn(host, Object.values(ENABLED_SOURCE_HOSTS).flat())
}

/** True when the host is shared by many venues (exactly, or a subdomain of one). */
export const isSharedHost = (host: string): boolean => hostIn(host, SHARED_HOSTS)
