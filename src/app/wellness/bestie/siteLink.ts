/**
 * A website as people type it (R21): `karmayoga.ae` becomes `https://karmayoga.ae`, `http://` becomes `https://`.
 * Shared by the Member's "Know a good spot?" form and Ren's "Add a place". The server stays strict: https only.
 */

/** Same hosts as the server's REFUSED_HOSTS (a test keeps them equal), so the form can say so before sending. */
export const REFUSED_SITE_HOSTS: readonly string[] = [
  'instagram.com', 'facebook.com', 'linktr.ee', 'tiktok.com',
  'talabat.com', 'deliveroo.ae', 'careemnow.com', 'noon.com',
  'wa.me', 'google.com', 'goo.gl', 'bit.ly',
  'fresha.com', 'booksy.com', 'treatwell.ae', 'treatwell.com',
  'thewellbeingvoice.com', 'platinumlist.net', 'happening.ae',
]

export function normaliseWebsite(v: string): string {
  const s = v.trim()
  if (s === '') return ''
  if (/^https:\/\//i.test(s)) return s
  if (/^http:\/\//i.test(s)) return `https://${s.slice(7)}`
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) return s
  return `https://${s}`
}

/** True when the (normalised) link is https with a usable host that is not a refused one. */
export function usableWebsite(v: string): boolean {
  let u: URL
  try { u = new URL(normaliseWebsite(v)) } catch { return false }
  if (u.protocol !== 'https:' || u.username || u.password) return false
  const host = u.hostname.toLowerCase().replace(/\.+$/, '').replace(/^www\./, '')
  if (!host.includes('.')) return false
  return !REFUSED_SITE_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))
}

export const WEBSITE_PROBLEM = 'Use the place’s own website, not Instagram, a delivery app or a listing site.'
