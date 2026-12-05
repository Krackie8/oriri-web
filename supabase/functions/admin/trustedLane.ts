/**
 * The trusted lane: when a find may go in without Ren's one-by-one review. Decided here, by code, never by the task
 * (spec §6). Deno-free so vitest can import it under Node.
 *
 * All of these must hold:
 *   - it came from the queue by Overture with confidence 0.7 or more, or by Ren's link (a Member suggestion never);
 *   - it has exactly one activity slug, and that slug is switched on in bestie.trusted_slugs;
 *   - every price was read off the venue's own site (the price source's host is the website's host);
 *   - every price range is tight: the lowest is above 0 and the highest at most twice it;
 *   - Google matched it.
 */

export type LaneInput = {
  route: 'overture' | 'ren' | 'member' | null // null: not from the queue
  overtureConfidence: number | null
  slugs: string[]
  trustedSlugs: ReadonlySet<string>
  activities: { priceMinAed: number; priceMaxAed: number; priceSource: string }[]
  website: string | undefined
  googleMatched: boolean
}

export const TRUSTED_MIN_CONFIDENCE = 0.7

/**
 * A site's host by the SQL rule (bestie.host_of): lower case, the scheme and a leading www. dropped, up to the first
 * `/`, `:`, `?` or `#`. Null when the text is not an http(s) address. The two must agree, as the SQL compares hosts too.
 */
export function hostOf(website: string | null | undefined): string | null {
  if (typeof website !== 'string') return null
  const m = /^https?:\/\/(?:www\.)?([^/:?#]+)/.exec(website.toLowerCase())
  return m ? m[1] : null
}

export function trustedEligible(i: LaneInput): boolean {
  const routeOk = i.route === 'ren' ||
    (i.route === 'overture' && i.overtureConfidence !== null && i.overtureConfidence >= TRUSTED_MIN_CONFIDENCE)
  if (!routeOk) return false
  if (i.slugs.length !== 1 || !i.trustedSlugs.has(i.slugs[0])) return false
  const site = hostOf(i.website)
  if (site === null || i.activities.length === 0) return false
  for (const a of i.activities) {
    if (hostOf(a.priceSource) !== site) return false
    if (!(a.priceMinAed > 0 && a.priceMaxAed <= 2 * a.priceMinAed)) return false
  }
  return i.googleMatched
}
