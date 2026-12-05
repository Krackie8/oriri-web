/**
 * The Saturday sweep's run routes: open a run, finish it, the Home area counts, "do we already know
 * this place?" and which places are due a re-read. Machine-facing (only the weekly cloud task calls
 * them, behind sweepAuth), so plain error words are fine. Deno-free so vitest can import it under
 * Node; index.tsx builds the deps (each runs one SQL statement through asServiceRole).
 *
 * - Area counts are never ids: only { area, members }.
 * - "Known" is worked out here (one normaliser for both sides) from the places that may count. A website on a
 *   shared host (Instagram, Linktree, a booking site: SHARED_HOSTS) never matches; only the name does there.
 */

import type { Context } from 'hono'
import { isUuid } from './members.ts'
import { SOURCE_KEYS, isSharedHost } from './sweepSources.ts'

export type RunFinish = {
  /** trusted: how many finds went in by the trusted lane (0 when an older task leaves it out). */
  counts: { found: number; changed: number; closed: number; held: number; failed: number; trusted: number }
  sources: Record<string, 'ok' | 'failed' | 'skipped'>
  reads: number
  error?: string
}
export type Candidate = { name: string; website?: string }
export type DuePlace = {
  placeId: string
  name: string
  website: string | null
  activities: { itemId: string; slug: string; priceSource: string | null }[]
}
export type FinishResult = 'finished' | 'notRunning' | 'notFound'

export interface SweepRunsDeps {
  openRun(model: string): Promise<string>
  finishRun(id: string, f: RunFinish): Promise<FinishResult>
  areaCounts(): Promise<{ area: string; members: number }[]>
  known(c: Candidate[]): Promise<boolean[]>
  due(limit: number): Promise<DuePlace[]>
}

export const MAX_CANDIDATES = 200
export const MAX_DUE = 100
const MAX_MODEL = 100
const MAX_ERROR = 500
const COUNT_KEYS = ['found', 'changed', 'closed', 'held', 'failed'] as const

// ---------- SQL ----------

export const OPEN_RUN_SQL = `insert into bestie.catalogue_runs (model) values ($1) returning id`

/** $1 run, $2 status, $3 counts and $4 sources as JSON text (::text::jsonb: postgres.js would double-encode a string typed jsonb), $5 reads, $6 error. One result word. */
export const FINISH_RUN_SQL = `with upd as (
  update bestie.catalogue_runs
  set status = $2, finished_at = now(), counts = $3::text::jsonb, sources = $4::text::jsonb, reads = $5::int, error = $6
  where id = $1::uuid and status = 'running'
  returning 1
)
select case
  when exists (select 1 from upd) then 'finished'
  when exists (select 1 from bestie.catalogue_runs where id = $1::uuid) then 'notRunning'
  else 'notFound'
end as result`

export const AREA_COUNTS_SQL = `select home_area as area, count(*)::int as members
from bestie.members
where home_area is not null
group by home_area
order by home_area`

/** Places that count as known: not a bad run, and not rejected as closed (by their latest review). */
export const KNOWN_PLACES_SQL = `select p.name, p.website
from bestie.places p
left join lateral (
  select r.reason from bestie.catalogue_reviews r
  where r.target = 'place' and r.place_id = p.id
  order by r.decided_at desc, r.id desc limit 1
) lr on true
where coalesce(lr.reason, '') <> 'bad_run'
  and not (p.status = 'rejected' and coalesce(lr.reason, '') = 'closed')`

/**
 * $1 limit. Approved places not read for 7 days, oldest first, with their approved activities. Google, Overture and
 * manual places alike (R16): a refresh re-reads prices and hours from the venue's site, and asks Google only whether
 * a Google place has closed.
 */
export const DUE_SQL = `select p.id as "placeId", p.name, p.website,
  coalesce((
    select json_agg(json_build_object('itemId', pa.catalogue_item_id, 'slug', coalesce(ci.slug, ''), 'priceSource', pa.evidence_url)
      order by ci.title, pa.catalogue_item_id)
    from bestie.place_activities pa
    join bestie.catalogue_items ci on ci.id = pa.catalogue_item_id
    where pa.place_id = p.id and pa.status = 'approved'
  ), '[]'::json) as activities
from bestie.places p
where p.status = 'approved' and p.source in ('google', 'overture', 'manual') and p.fetched_at < now() - interval '7 days'
order by p.fetched_at, p.id
limit $1::int`

// ---------- pure rules ----------

/** failed when an error came with it or no source was read (none `ok`: all skipped or failed); otherwise done. */
export function runStatus(f: RunFinish): 'done' | 'failed' {
  if (f.error) return 'failed'
  return Object.values(f.sources).some((s) => s === 'ok') ? 'done' : 'failed'
}

export function finishParams(id: string, f: RunFinish): unknown[] {
  return [id, runStatus(f), JSON.stringify(f.counts), JSON.stringify(f.sources), f.reads, f.error ?? null]
}

/** Lowercased, punctuation removed, the word "dubai" removed, whitespace collapsed. */
export function normaliseName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .split(/\s+/)
    .filter((w) => w && w !== 'dubai')
    .join(' ')
}

/** The site's host without a leading www, lowercased; null when it is not a readable address. */
export function domainOf(website: string | null | undefined): string | null {
  if (typeof website !== 'string') return null
  const raw = website.trim()
  if (!raw) return null
  try {
    const host = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`).hostname.toLowerCase().replace(/^www\./, '')
    return host.includes('.') ? host : null
  } catch {
    return null
  }
}

export type KnownRow = { name: string; website: string | null }

/** The website's host for the known check, or null when it has none or it is a shared host (SHARED_HOSTS). */
function ownDomain(website: string | null | undefined): string | null {
  const d = domainOf(website)
  return d !== null && !isSharedHost(d) ? d : null
}

/** Known when the candidate's own (not shared) website host is a stored place's, or its normalised name is. */
export function knownFrom(cs: Candidate[], rows: KnownRow[]): boolean[] {
  const domains = new Set<string>()
  const names = new Set<string>()
  for (const r of rows) {
    const d = ownDomain(r.website)
    if (d !== null) domains.add(d)
    const n = normaliseName(r.name)
    if (n !== '') names.add(n)
  }
  return cs.map((c) => {
    const d = ownDomain(c.website)
    const n = normaliseName(c.name)
    return (d !== null && domains.has(d)) || (n !== '' && names.has(n))
  })
}

export const isKnown = (c: Candidate, rows: KnownRow[]): boolean => knownFrom([c], rows)[0]

export function areaCountsFrom(rows: unknown): { area: string; members: number }[] {
  if (!Array.isArray(rows)) return []
  const out: { area: string; members: number }[] = []
  for (const r of rows) {
    if (!r || typeof r !== 'object') continue
    const { area, members } = r as { area?: unknown; members?: unknown }
    const n = Number(members)
    if (typeof area === 'string' && area && Number.isFinite(n)) out.push({ area, members: n })
  }
  return out
}

export function dueFrom(rows: unknown): DuePlace[] {
  if (!Array.isArray(rows)) return []
  return rows.map((r) => {
    const x = r as { placeId: string; name: string; website?: string | null; activities?: { itemId: string; slug?: string | null; priceSource?: string | null }[] | null }
    return {
      placeId: x.placeId,
      name: x.name,
      website: x.website ?? null,
      activities: (x.activities ?? []).map((a) => ({ itemId: a.itemId, slug: a.slug ?? '', priceSource: a.priceSource ?? null })),
    }
  })
}

const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0

/** The finish body, or the first problem in plain words. */
export function parseFinish(body: unknown): RunFinish | string {
  if (!body || typeof body !== 'object') return 'Send the run result as JSON'
  const b = body as Record<string, unknown>
  const cs = b.counts
  if (!cs || typeof cs !== 'object') return 'counts must be an object'
  const counts = {} as RunFinish['counts']
  for (const k of COUNT_KEYS) {
    const v = (cs as Record<string, unknown>)[k]
    if (!isCount(v)) return `counts.${k} must be a whole number, 0 or more`
    counts[k] = v
  }
  const trusted = (cs as Record<string, unknown>).trusted
  if (trusted !== undefined && !isCount(trusted)) return 'counts.trusted must be a whole number, 0 or more'
  counts.trusted = trusted === undefined ? 0 : trusted
  const ss = b.sources
  if (!ss || typeof ss !== 'object' || Array.isArray(ss)) return 'sources must be an object'
  const sources: RunFinish['sources'] = {}
  for (const [k, v] of Object.entries(ss)) {
    if (!SOURCE_KEYS.includes(k)) return `sources has a key that is not a source: ${JSON.stringify(k).slice(0, 60)}`
    if (v !== 'ok' && v !== 'failed' && v !== 'skipped') return `sources.${k} must be ok, failed or skipped`
    sources[k] = v
  }
  if (!isCount(b.reads)) return 'reads must be a whole number, 0 or more'
  if (Object.keys(sources).length === 0) return 'sources must name at least one source'
  const out: RunFinish = { counts, sources, reads: b.reads }
  if (b.error !== undefined && b.error !== null) {
    if (typeof b.error !== 'string') return 'error must be text'
    const e = b.error.trim()
    if (e.length > MAX_ERROR) return `error must be ${MAX_ERROR} characters or fewer`
    if (e) out.error = e
  }
  return out
}

export function parseCandidates(body: unknown): Candidate[] | string {
  const list = body && typeof body === 'object' ? (body as { candidates?: unknown }).candidates : undefined
  if (!Array.isArray(list)) return 'candidates must be a list'
  if (list.length > MAX_CANDIDATES) return `Send at most ${MAX_CANDIDATES} candidates at a time`
  const out: Candidate[] = []
  for (const c of list) {
    if (!c || typeof c !== 'object') return 'Each candidate needs a name'
    const { name, website } = c as { name?: unknown; website?: unknown }
    if (typeof name !== 'string' || !name.trim()) return 'Each candidate needs a name'
    if (website !== undefined && website !== null && typeof website !== 'string') return 'website must be text'
    out.push(typeof website === 'string' && website.trim() ? { name: name.trim(), website: website.trim() } : { name: name.trim() })
  }
  return out
}

// ---------- handlers (the caller has already passed sweepAuth) ----------

const readJson = (c: Context) => c.req.json().catch(() => null)

export async function openSweepRun(c: Context, deps: Pick<SweepRunsDeps, 'openRun'>): Promise<Response> {
  const body = await readJson(c)
  const model = body && typeof body === 'object' ? (body as { model?: unknown }).model : undefined
  if (typeof model !== 'string' || !model.trim() || model.trim().length > MAX_MODEL) {
    return c.json({ error: `model must be 1 to ${MAX_MODEL} characters` }, 400)
  }
  try {
    return c.json({ runId: await deps.openRun(model.trim()) })
  } catch (err) {
    console.error('admin/sweep/runs: failed', (err as { message?: string } | null)?.message)
    return c.json({ error: 'Could not open the run' }, 500)
  }
}

export async function finishSweepRun(c: Context, deps: Pick<SweepRunsDeps, 'finishRun'>): Promise<Response> {
  const id = c.req.param('runId') ?? ''
  if (!isUuid(id)) return c.json({ error: 'Not found' }, 404)
  const parsed = parseFinish(await readJson(c))
  if (typeof parsed === 'string') return c.json({ error: parsed }, 400)
  try {
    const result = await deps.finishRun(id, parsed)
    if (result === 'notFound') return c.json({ error: 'Not found' }, 404)
    if (result === 'notRunning') return c.json({ error: 'That run is not running' }, 409)
    return c.json({ status: runStatus(parsed) })
  } catch (err) {
    console.error('admin/sweep/finish: failed', (err as { message?: string } | null)?.message)
    return c.json({ error: 'Could not finish the run' }, 500)
  }
}

export async function getAreas(c: Context, deps: Pick<SweepRunsDeps, 'areaCounts'>): Promise<Response> {
  try {
    return c.json({ areas: await deps.areaCounts() })
  } catch (err) {
    console.error('admin/sweep/areas: failed', (err as { message?: string } | null)?.message)
    return c.json({ error: 'Could not load the areas' }, 500)
  }
}

export async function sweepKnown(c: Context, deps: Pick<SweepRunsDeps, 'known'>): Promise<Response> {
  const parsed = parseCandidates(await readJson(c))
  if (typeof parsed === 'string') return c.json({ error: parsed }, 400)
  try {
    return c.json({ known: parsed.length ? await deps.known(parsed) : [] })
  } catch (err) {
    console.error('admin/sweep/known: failed', (err as { message?: string } | null)?.message)
    return c.json({ error: 'Could not check the places' }, 500)
  }
}

export async function getDue(c: Context, deps: Pick<SweepRunsDeps, 'due'>): Promise<Response> {
  const raw = c.req.query('limit')
  let limit = MAX_DUE
  if (raw !== undefined) {
    limit = /^\d+$/.test(raw) ? Number(raw) : NaN
    if (!Number.isInteger(limit) || limit < 1 || limit > MAX_DUE) return c.json({ error: `limit must be 1 to ${MAX_DUE}` }, 400)
  }
  try {
    return c.json({ places: await deps.due(limit) })
  } catch (err) {
    console.error('admin/sweep/due: failed', (err as { message?: string } | null)?.message)
    return c.json({ error: 'Could not load the places' }, 500)
  }
}
