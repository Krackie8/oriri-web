/**
 * The sweep door's refresh of an approved place: the door reads Google itself (Place Details, one `refresh`
 * call, businessStatus only: whether it has closed for good) and the task posts the prices and the opening hours it
 * re-read from the venue's own site (`openingHours`, cleaned and sent as `siteHours`). No Google position or hours. Machine-facing, so plain words are
 * fine. Deno-free so vitest can import it under Node; index.tsx builds the deps.
 *
 * A refresh goes: validate -> cheap SQL pre-check (run open, place approved, which of its activities are
 * approved) -> Google, for a Google place only -> bestie.sweep_refresh_place, which re-checks the run and the place
 * under their locks, applies the changes and logs each in catalogue_changes. A closed run, a place that
 * isn't approved, or a price for an activity the place doesn't have never spends a Google call.
 *
 * - A refresh never adds an activity and never touches a pending or rejected place (`notApproved`).
 * - A price for an activity that is not an approved activity of the place is refused (`unknownActivity`),
 *   not quietly ignored, so the task learns its slug was wrong.
 * - A refresh is not a find: it never counts toward the run's 30.
 * - An Overture or manual place (R16) has no Google ID: no Google call, no reservation and no key are needed, and it
 *   is written with its prices and site hours, closed false.
 */

import type { Context } from 'hono'
import { PRICE_ORDER } from './catalogue.ts'
import { refreshFromGoogle } from './googleMatch.ts'
import { isUuid } from './members.ts'
import { Bad, bad, cleanHours, given, minutes, money, rec, runId, text } from './sweepFinds.ts'

export type RefreshPrice = { slug: string; priceMinAed: number; priceMaxAed: number; durationMin?: number }
/** siteHours: the venue's own site's hours, from the body's openingHours (absent when none, or not of the one shape). */
export type RefreshBody = { runId: string; placeId: string; prices: RefreshPrice[]; siteHours?: { weekdayDescriptions: string[] } }
export type RefreshRefusal = 'invalid' | 'runNotOpen' | 'notApproved' | 'unknownActivity' | 'paused'
export type RefreshOutcome = { changed: number; closed: boolean } | { refused: RefreshRefusal; problem?: string }

/** What the cheap SQL pre-check says: is the run open, the place (null when there is none), and its approved activities' slugs. */
export type RefreshPrecheck = {
  open: boolean
  place: { status: string; source: string; sourceId: string } | null
  slugs: string[]
}
export type RefreshWrite = RefreshBody & { closed: boolean }
export type RefreshWriteResult = { changed: number; closed: boolean } | 'runNotOpen' | 'notApproved'

export interface SweepRefreshDeps {
  precheck(runId: string, placeId: string): Promise<RefreshPrecheck>
  apply(w: RefreshWrite): Promise<RefreshWriteResult>
  google: {
    key: string | null
    fetch: typeof fetch
    reserve(kind: 'refresh', n: number, cap: number): Promise<boolean>
  }
}

// ---------- SQL ----------

/** $1 run, $2 place (both uuids). One row with a `result` json column; `place` is null when there is none. */
export const REFRESH_PRECHECK_SQL = `select json_build_object(
  'open', exists (select 1 from bestie.catalogue_runs where id = $1::uuid and status = 'running'),
  'place', (select json_build_object('status', p.status, 'source', p.source, 'sourceId', p.source_id)
    from bestie.places p where p.id = $2::uuid),
  'slugs', coalesce((select json_agg(ci.slug)
    from bestie.place_activities pa join bestie.catalogue_items ci on ci.id = pa.catalogue_item_id
    where pa.place_id = $2::uuid and pa.status = 'approved' and ci.slug is not null), '[]'::json)
) as result`
// $1 is JSON text. `::text::jsonb`, not `::jsonb`: postgres.js would encode a string given as jsonb a second time, into a JSON string.
export const REFRESH_APPLY_SQL = 'select bestie.sweep_refresh_place($1::text::jsonb) as result'

export function refreshPrecheckFrom(row: unknown): RefreshPrecheck {
  const r = rec0(row)
  const p = r.place && typeof r.place === 'object' ? rec0(r.place) : null
  return {
    open: r.open === true,
    place: p ? { status: String(p.status), source: String(p.source), sourceId: typeof p.sourceId === 'string' ? p.sourceId : '' } : null,
    slugs: Array.isArray(r.slugs) ? r.slugs.map(String) : [],
  }
}

export function refreshWriteFrom(row: unknown): RefreshWriteResult {
  const r = rec0(row)
  if (r.refused === 'runNotOpen' || r.refused === 'notApproved') return r.refused
  if (typeof r.changed === 'number' && typeof r.closed === 'boolean') return { changed: r.changed, closed: r.closed }
  throw new Error('the refresh write gave no result')
}

const rec0 = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? v : {}) as Record<string, unknown>

// ---------- validation ----------

const MAX_PRICES = 10

/** The body, or the first problem in plain words. Prices follow the finds' rules: 0 <= min <= max <= 5000. */
export function parseRefresh(body: unknown): RefreshBody | string {
  try {
    const b = rec(body)
    const placeId = typeof b.placeId === 'string' && isUuid(b.placeId) ? b.placeId : bad('placeId must be the id of an approved place')
    const out: RefreshBody = { runId: runId(b.runId), placeId, prices: [] }
    if (given(b.prices)) {
      if (!Array.isArray(b.prices) || b.prices.length > MAX_PRICES) bad(`prices must be a list of at most ${MAX_PRICES}`)
      const seen = new Set<string>()
      for (const raw of b.prices as unknown[]) {
        const a = rec(raw)
        const slug = text(a.slug, 'slug', 100)
        if (seen.has(slug)) bad(`${slug} is listed twice`)
        seen.add(slug)
        const priceMinAed = money(a.priceMinAed, 'priceMinAed')
        const priceMaxAed = money(a.priceMaxAed, 'priceMaxAed')
        if (priceMinAed > priceMaxAed) bad(PRICE_ORDER)
        const price: RefreshPrice = { slug, priceMinAed, priceMaxAed }
        if (given(a.durationMin)) price.durationMin = minutes(a.durationMin, 'durationMin')
        out.prices.push(price)
      }
    }
    const hours = cleanHours(b.openingHours)
    if (hours) out.siteHours = hours
    return out
  } catch (e) {
    if (e instanceof Bad) return e.message
    throw e
  }
}

// ---------- handler (the caller has already passed sweepAuth) ----------

const refused = (r: RefreshRefusal, problem?: string): { result: RefreshOutcome } => ({ result: problem ? { refused: r, problem } : { refused: r } })

export async function postRefresh(c: Context, deps: SweepRefreshDeps): Promise<Response> {
  const body = parseRefresh(await c.req.json().catch(() => null))
  if (typeof body === 'string') return c.json(refused('invalid', body))
  try {
    const pre = await deps.precheck(body.runId, body.placeId)
    if (!pre.open) return c.json(refused('runNotOpen'))
    if (!pre.place || pre.place.status !== 'approved') return c.json(refused('notApproved', 'Only an approved place can be refreshed'))
    const fromGoogle = pre.place.source === 'google'
    if (fromGoogle && !pre.place.sourceId.trim()) return c.json(refused('invalid', 'That place has no Google ID to refresh from'))
    const approved = new Set(pre.slugs)
    const stray = body.prices.find((p) => !approved.has(p.slug))
    if (stray) return c.json(refused('unknownActivity', `${stray.slug} is not an approved activity of this place`))

    let closed = false
    if (fromGoogle) {
      const { key } = deps.google
      if (!key) return c.json({ error: 'Google is not connected' }, 502)
      const facts = await refreshFromGoogle(pre.place.sourceId, key, deps.google.fetch, deps.google.reserve)
      if (facts === 'paused') return c.json(refused('paused', 'The Google refresh allowance for this month is used up'))
      if (facts === 'unavailable') return c.json({ error: 'Google could not be reached' }, 502)
      closed = facts.closed
    }

    const written = await deps.apply({ ...body, closed })
    if (written === 'runNotOpen') return c.json(refused('runNotOpen'))
    if (written === 'notApproved') return c.json(refused('notApproved', 'Only an approved place can be refreshed'))
    return c.json({ result: written })
  } catch (err) {
    console.error('admin/sweep/refresh: failed', (err as { message?: string } | null)?.message)
    return c.json({ error: 'Could not store the refresh' }, 500)
  }
}
