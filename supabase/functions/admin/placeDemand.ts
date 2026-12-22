/**
 * Place demand and stale prices, read side for Ren. Deno-free so vitest can import it under Node;
 * index.tsx builds the deps (each runs one SQL statement and returns its rows).
 *
 * - Demand: per ISO week (Dubai, Monday), catalogue activity title and Check-in area. "Shown" counts the
 *   Suggestions of place activities that stayed on her plan (shown, accepted, completed); "taps" its distinct
 *   venue-or-search taps (a repeat tap on the same venue counts once); "went" her live Completions that named a place or "somewhere else".
 * - A cell with fewer than K_MIN distinct Members shows no numbers at all (null), never per Member.
 *   The floor is applied here, not only in SQL, so no caller can skip it.
 */

import type { Context } from 'hono'

export const K_MIN = 5
export const STALE_DAYS = 45
export const DEFAULT_WEEKS = 4
export const MAX_WEEKS = 26

export type DemandRow = { weekStart: string; activity: string; area: string; shown: number | null; taps: number | null; went: number | null; members: number | null }
export type StalePrice = { placeId: string; placeName: string; activity: string; priceCheckedAt: string | null; days: number | null }

/** $1::int = how many weeks back, this week included. Counts are real; the floor is applied in demandFrom. */
export const DEMAND_SQL = `with s as (
  select s.id, s.member_id, ci.title as activity, coalesce(k.area, 'Unknown') as area,
    to_char(date_trunc('week', s.created_at at time zone 'Asia/Dubai'), 'YYYY-MM-DD') as week_start,
    (select count(distinct (t.suggestion_id, coalesce(t.place_id::text, 'search'))) from bestie.place_taps t where t.suggestion_id = s.id) as taps,
    (select count(*) from bestie.completions c
      where c.suggestion_id = s.id and c.undone_at is null and (c.went_place_id is not null or c.went_elsewhere)) as went
  from bestie.suggestions s
  join bestie.catalogue_items ci on ci.id = s.catalogue_item_id
  left join bestie.check_ins k on k.id = s.check_in_id
  where s.place_scope is not null
    and s.outcome in ('shown', 'accepted', 'completed')
    and s.created_at >= (date_trunc('week', now() at time zone 'Asia/Dubai') - (($1::int - 1) * interval '1 week')) at time zone 'Asia/Dubai'
)
select week_start, activity, area, count(*) as shown, sum(taps) as taps, sum(went) as went,
  count(distinct member_id) as members
from s
group by week_start, activity, area
order by week_start desc, activity, area`

/** Approved activities at approved places whose price was last checked over STALE_DAYS ago, or never. Never-checked first, then oldest. */
export const STALE_SQL = `select pl.id as place_id, pl.name as place_name, ci.title as activity, pa.price_checked_at,
  case when pa.price_checked_at is null then null
    else floor(extract(epoch from (now() - pa.price_checked_at)) / 86400)::int end as days
from bestie.place_activities pa
join bestie.places pl on pl.id = pa.place_id and pl.status = 'approved'
join bestie.catalogue_items ci on ci.id = pa.catalogue_item_id
where pa.status = 'approved'
  and (pa.price_checked_at is null or pa.price_checked_at < now() - interval '${STALE_DAYS} days')
order by pa.price_checked_at asc nulls first, pl.name, ci.title`

const rec = (v: unknown): Record<string, unknown> =>
  (v && typeof v === 'object' && !Array.isArray(v) ? v : {}) as Record<string, unknown>
const rows = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.map(rec) : [])

export function demandFrom(raw: unknown): DemandRow[] {
  return rows(raw).map((r) => {
    const members = Number(r.members)
    const base = { weekStart: String(r.week_start), activity: String(r.activity), area: String(r.area) }
    return members >= K_MIN
      ? { ...base, shown: Number(r.shown), taps: Number(r.taps), went: Number(r.went), members }
      : { ...base, shown: null, taps: null, went: null, members: null }
  })
}

export function staleFrom(raw: unknown): StalePrice[] {
  return rows(raw).map((r) => {
    const at = r.price_checked_at
    const when = at === null || at === undefined ? null : at instanceof Date ? at.toISOString() : String(at)
    return {
      placeId: String(r.place_id), placeName: String(r.place_name), activity: String(r.activity),
      priceCheckedAt: when, days: r.days === null || r.days === undefined ? null : Number(r.days),
    }
  })
}

export interface PlaceDemandDeps {
  /** Runs DEMAND_SQL with the number of weeks; returns its rows. */
  demand(weeks: number): Promise<unknown>
  /** Runs STALE_SQL; returns its rows. */
  stale(): Promise<unknown>
}

const failed = (c: Context, what: string, err: unknown) => {
  console.error(`admin/placeDemand: ${what} failed`, (err as { message?: string } | null)?.message)
  return c.json({ problem: 'Something went wrong. Try again.' }, 500)
}

export async function getDemand(c: Context, deps: PlaceDemandDeps): Promise<Response> {
  const raw = c.req.query('weeks')
  const weeks = raw === undefined ? DEFAULT_WEEKS : /^\d{1,2}$/.test(raw) ? Number(raw) : NaN
  if (!Number.isInteger(weeks) || weeks < 1 || weeks > MAX_WEEKS) {
    return c.json({ problem: `weeks must be a whole number from 1 to ${MAX_WEEKS}.` }, 400)
  }
  try { return c.json({ data: demandFrom(await deps.demand(weeks)) }, 200) } catch (err) { return failed(c, 'demand', err) }
}

export async function getStalePrices(c: Context, deps: PlaceDemandDeps): Promise<Response> {
  try { return c.json({ data: staleFrom(await deps.stale()) }, 200) } catch (err) { return failed(c, 'stale prices', err) }
}
