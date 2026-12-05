/**
 * Ren's intake routes: add a place by its website, the list of places that went in without her, taking one out again,
 * the queue's counts, and the trusted-slug switches. Deno-free so vitest can import it under Node; index.tsx builds
 * the deps (each runs one SQL statement as service_role) and app.ts mounts the handlers behind admin(...).
 *
 * - A link must be https, with a host that is not a social page, link page, delivery app or listing site (REFUSED_HOSTS).
 * - The area is one of the Home areas (never 'Somewhere else') or 'Dubai (other)'.
 * - A remove reason is one of the existing reject reasons (REJECT_REASONS); 'bad_run' is never one.
 * - Answers the brief's shapes as they are; a problem is `{ problem }` in her words, like the other catalogue routes.
 */

import type { Context } from 'hono'
import type { AdminUser } from './app.ts'
import { REJECT_REASONS, type RejectReason } from './catalogue.ts'
import { isUuid } from './members.ts'
import { HOME_AREAS } from '../server/join.ts'
import { SHARED_HOSTS, hostIn } from './sweepSources.ts'
import { hostOf } from './trustedLane.ts'

/**
 * Hosts a link may not be on: social and link pages, delivery apps, and the listing sites (which say nothing about
 * which venue it is). Task 7 copies this list into `make-server`, and a test keeps the two equal.
 */
export const REFUSED_HOSTS: readonly string[] = [...new Set([
  'instagram.com', 'facebook.com', 'linktr.ee', 'tiktok.com',
  'talabat.com', 'deliveroo.ae', 'careemnow.com', 'noon.com',
  // The listing sites and the other hosts many venues share (wa.me, link shorteners, booking sites).
  ...SHARED_HOSTS,
])]

/** The Home areas Ren may pick, and 'Dubai (other)' for a venue outside them. */
export const INTAKE_AREAS: readonly string[] = [...HOME_AREAS.filter((a) => a !== 'Somewhere else'), 'Dubai (other)']

export type IntakeResult = 'queued' | 'duplicate' | 'tooMany'
export type RemoveResult = 'removed' | 'notApproved' | 'notTrusted'
export type TrustedPlace = { placeId: string; name: string; area: string | null; slug: string; priceMinAed: number; priceMaxAed: number; approvedAt: string }
export type IntakeCount = { route: string; state: string; n: number }
export type IntakeRecent = { intakeId: string; route: string; name: string | null; website: string | null; state: string; outcome: string | null; createdAt: string }
export type SlugSwitch = { slug: string; title: string | null; on: boolean; removed30d: number; trusted30d: number }

export interface CatalogueIntakeDeps {
  /** Runs INTAKE_ADD_SQL for Ren; returns its answer. */
  add(by: string, website: string, area: string, note: string | null): Promise<IntakeResult>
  trusted(days: number): Promise<TrustedPlace[]>
  remove(actor: string, placeId: string, reason: RejectReason, note: string | null): Promise<RemoveResult>
  counts(): Promise<IntakeCount[]>
  recent(): Promise<IntakeRecent[]>
  slugs(): Promise<SlugSwitch[]>
  /** False when there is no such slug. */
  setSlug(slug: string, on: boolean): Promise<boolean>
}

// ---------- SQL ----------

export const INTAKE_ADD_SQL = "select bestie.intake_add('ren', $1::uuid, null, $2, $3, null, $4) as result"
export const REMOVE_SQL = 'select bestie.remove_trusted_place($1::uuid, $2::uuid, $3, $4) as result'

/**
 * Places that are approved now and whose latest place review is the trusted lane's, within $1 days, newest first,
 * with the one activity they went in with (a trusted place has exactly one slug).
 */
export const TRUSTED_SQL = `select pl.id as place_id, pl.name, pl.area, a.slug, a.price_min_aed, a.price_max_aed, l.decided_at as approved_at
from (
  select distinct on (r.place_id) r.place_id, r.decision, r.note, r.decided_by, r.decided_at
  from bestie.catalogue_reviews r
  where r.target = 'place'
  order by r.place_id, r.decided_at desc, r.id desc
) l
join bestie.places pl on pl.id = l.place_id and pl.status = 'approved'
cross join lateral (
  select ci.slug, pa.price_min_aed, pa.price_max_aed
  from bestie.place_activities pa join bestie.catalogue_items ci on ci.id = pa.catalogue_item_id
  where pa.place_id = pl.id and pa.status = 'approved'
  order by ci.slug limit 1
) a
where l.decision = 'approved' and l.note = 'trusted lane' and l.decided_by is null
  and l.decided_at >= now() - make_interval(days => $1::int)
order by l.decided_at desc, pl.id`

export const INTAKE_COUNTS_SQL = `select route, state, count(*)::int as n
from bestie.catalogue_intake group by route, state order by route, state`

export const INTAKE_RECENT_SQL = `select id, route, name, website, state, outcome, created_at
from bestie.catalogue_intake where route in ('ren', 'member') order by created_at desc, id limit 50`

/**
 * Per slug, with its activity's name (the Catalogue's title), the last 30 days: trusted30d is the places the trusted lane approved with that slug; removed30d is those a
 * person has since rejected as a removal. A run undo's 'bad_run' rejection also carries the actor, so it is left out by its reason.
 */
export const SLUGS_SQL = `with t as (
  select r.place_id, r.decided_at
  from bestie.catalogue_reviews r
  where r.target = 'place' and r.decision = 'approved' and r.note = 'trusted lane' and r.decided_by is null
    and r.decided_at >= now() - interval '30 days'
), rm as (
  select distinct t.place_id
  from t join bestie.catalogue_reviews x
    on x.target = 'place' and x.place_id = t.place_id and x.decision = 'rejected' and x.decided_by is not null
   and x.reason is distinct from 'bad_run'
   and x.decided_at > t.decided_at
), tp as (
  select distinct ci.slug, t.place_id
  from t join bestie.place_activities pa on pa.place_id = t.place_id
  join bestie.catalogue_items ci on ci.id = pa.catalogue_item_id
)
select ts.slug, ci.title as title, ts."on" as "on",
  (select count(*) from tp where tp.slug = ts.slug)::int as trusted30d,
  (select count(*) from tp where tp.slug = ts.slug and tp.place_id in (select place_id from rm))::int as removed30d
from bestie.trusted_slugs ts left join bestie.catalogue_items ci on ci.slug = ts.slug order by ts.slug`

export const SET_SLUG_SQL = 'update bestie.trusted_slugs set "on" = $2::boolean where slug = $1 returning slug'

// ---------- mapping ----------

type Row = Record<string, unknown>
const text = (v: unknown): string | null => (v === null || v === undefined ? null : String(v))
const num = (v: unknown): number => Number(v)
const iso = (v: unknown): string => (v instanceof Date ? v.toISOString() : String(v))

export function intakeResultFrom(v: unknown): IntakeResult {
  if (v === 'queued' || v === 'duplicate' || v === 'tooMany') return v
  throw new Error('intake_add gave an unknown result')
}
export function removeResultFrom(v: unknown): RemoveResult {
  if (v === 'removed' || v === 'notApproved' || v === 'notTrusted') return v
  throw new Error('remove_trusted_place gave an unknown result')
}
export const trustedFrom = (rows: Row[]): TrustedPlace[] => rows.map((r) => ({
  placeId: String(r.place_id), name: String(r.name), area: text(r.area), slug: String(r.slug),
  priceMinAed: num(r.price_min_aed), priceMaxAed: num(r.price_max_aed), approvedAt: iso(r.approved_at),
}))
export const countsFrom = (rows: Row[]): IntakeCount[] => rows.map((r) => ({ route: String(r.route), state: String(r.state), n: num(r.n) }))
export const recentFrom = (rows: Row[]): IntakeRecent[] => rows.map((r) => ({
  intakeId: String(r.id), route: String(r.route), name: text(r.name), website: text(r.website), state: String(r.state),
  outcome: text(r.outcome), createdAt: iso(r.created_at),
}))
export const slugsFrom = (rows: Row[]): SlugSwitch[] => rows.map((r) => ({
  slug: String(r.slug), title: text(r.title), on: r.on === true, removed30d: num(r.removed30d), trusted30d: num(r.trusted30d),
}))

// ---------- rules ----------

const NOTE_MAX = 280
const WEBSITE_MAX = 500
const NEED_HTTPS = 'Use the venue’s own website, starting with https://.'
const REFUSED = 'That link is a social page, a delivery app or a listing site. Use the venue’s own website.'
const PICK_AREA = 'Pick an area.'
const PICK_REASON = 'Pick a reason.'
const TOO_LONG = "That's longer than it can be."
const GONE = "That's no longer here."
const UNCLEAR = "That didn't come through right. Try again."

export class IntakeProblem extends Error {}
const refuse = (m: string): never => { throw new IntakeProblem(m) }

const obj = (v: unknown): Record<string, unknown> =>
  (v && typeof v === 'object' && !Array.isArray(v) ? v : refuse(UNCLEAR)) as Record<string, unknown>
function note(v: unknown): string | null {
  if (v === undefined || v === null) return null
  if (typeof v !== 'string') return refuse(UNCLEAR)
  const s = v.trim()
  if (s.length > NOTE_MAX) return refuse(TOO_LONG)
  return s === '' ? null : s
}

/**
 * True when a host (lower case, trailing dots dropped) can't be a venue's public site: empty, dotless, localhost (or a
 * .localhost name), or an IP literal (v4 in any form the URL parser accepts, or v6 in brackets).
 */
export function unusableHost(host: string): boolean {
  return host === '' || !host.includes('.') || host === 'localhost' || host.endsWith('.localhost')
    || host.startsWith('[') || host.includes(':') || /^[\d.]+$/.test(host) || /^\d+$/.test(host.split('.').pop() ?? '')
}

/** The scheme in lower case (`HTTPS://x.ae` is `https://x.ae`), so the database's `like 'https://%'` check holds. */
export const lowerScheme = (s: string): string => s.replace(/^[a-z][a-z0-9+.-]*:/i, (m) => m.toLowerCase())

/** The link, trimmed and with its scheme in lower case, when it is https and its host is usable and not refused. */
export function cleanWebsite(v: unknown): string {
  if (typeof v !== 'string') return refuse(NEED_HTTPS)
  const s = lowerScheme(v.trim())
  if (s.length > WEBSITE_MAX) return refuse(TOO_LONG)
  let u: URL
  try { u = new URL(s) } catch { return refuse(NEED_HTTPS) }
  if (u.protocol !== 'https:' || u.username || u.password) return refuse(NEED_HTTPS)
  // A trailing dot is the same host (https://instagram.com./x), so it is dropped before the match. Both readings must
  // be clear: the URL parser's (which turns 0x7f.1 into 127.0.0.1) and the SQL rule's (hostOf).
  const hosts = [u.hostname, hostOf(s)].map((h) => (h ?? '').toLowerCase().replace(/\.+$/, '').replace(/^www\./, ''))
  if (hosts.some(unusableHost)) return refuse(NEED_HTTPS)
  if (hosts.some((h) => hostIn(h, REFUSED_HOSTS))) return refuse(REFUSED)
  return s
}

export function cleanIntake(body: unknown): { website: string; area: string; note: string | null } {
  const b = obj(body)
  const website = cleanWebsite(b.website)
  const area = typeof b.area === 'string' ? b.area : ''
  if (!INTAKE_AREAS.includes(area)) refuse(PICK_AREA)
  return { website, area, note: note(b.note) }
}

export function cleanRemove(body: unknown): { reason: RejectReason; note: string | null } {
  const b = obj(body)
  const reason = REJECT_REASONS.find((r) => r === b.reason)
  if (!reason) refuse(PICK_REASON)
  return { reason: reason as RejectReason, note: note(b.note) }
}

/** Whole days from 1 to 90; 7 when absent or not a whole number. */
export function cleanDays(v: string | undefined): number {
  const n = v !== undefined && /^\d{1,3}$/.test(v) ? Number(v) : 7
  return n >= 1 && n <= 90 ? n : 7
}

// ---------- handlers ----------

const failed = (c: Context, what: string, err: unknown) => {
  console.error(`admin/catalogueIntake: ${what} failed`, (err as { message?: string } | null)?.message)
  return c.json({ problem: 'Something went wrong. Try again.' }, 500)
}
const readBody = (c: Context) => c.req.json().catch(() => null) as Promise<unknown>

async function clean<B>(c: Context, fn: (b: unknown) => B): Promise<B | Response> {
  try { return fn(await readBody(c)) } catch (e) {
    if (e instanceof IntakeProblem) return c.json({ problem: e.message }, 400)
    throw e
  }
}

export async function postIntakeAdd(c: Context, deps: CatalogueIntakeDeps, user: AdminUser): Promise<Response> {
  const b = await clean(c, cleanIntake)
  if (b instanceof Response) return b
  try {
    const result = await deps.add(user.id, b.website, b.area, b.note)
    // tooMany is for Members only; Ren is never limited, so it is never an answer here.
    if (result === 'tooMany') throw new Error('intake_add limited Ren')
    return c.json({ result }, 200)
  } catch (err) { return failed(c, 'add', err) }
}

export async function getTrusted(c: Context, deps: CatalogueIntakeDeps): Promise<Response> {
  try { return c.json({ places: await deps.trusted(cleanDays(c.req.query('days'))) }, 200) } catch (err) { return failed(c, 'trusted', err) }
}

export async function postRemove(c: Context, deps: CatalogueIntakeDeps, user: AdminUser): Promise<Response> {
  const id = c.req.param('placeId') ?? ''
  if (!isUuid(id)) return c.json({ problem: GONE }, 404)
  const b = await clean(c, cleanRemove)
  if (b instanceof Response) return b
  try { return c.json({ result: await deps.remove(user.id, id, b.reason, b.note) }, 200) } catch (err) { return failed(c, 'remove', err) }
}

export async function getIntake(c: Context, deps: CatalogueIntakeDeps): Promise<Response> {
  try {
    const [counts, recent] = await Promise.all([deps.counts(), deps.recent()])
    return c.json({ counts, recent }, 200)
  } catch (err) { return failed(c, 'intake', err) }
}

export async function getSlugs(c: Context, deps: CatalogueIntakeDeps): Promise<Response> {
  try { return c.json({ slugs: await deps.slugs() }, 200) } catch (err) { return failed(c, 'slugs', err) }
}

export async function postSlug(c: Context, deps: CatalogueIntakeDeps): Promise<Response> {
  const slug = c.req.param('slug') ?? ''
  const body = await readBody(c)
  const on = body && typeof body === 'object' ? (body as { on?: unknown }).on : undefined
  if (typeof on !== 'boolean') return c.json({ problem: UNCLEAR }, 400)
  if (!/^[a-z0-9_-]{1,40}$/.test(slug)) return c.json({ problem: GONE }, 404)
  try {
    return (await deps.setSlug(slug, on)) ? c.json({ ok: true }, 200) : c.json({ problem: GONE }, 404)
  } catch (err) { return failed(c, 'slug', err) }
}
