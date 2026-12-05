/**
 * Catalogue review, read side: the three statements behind the list, a place card and the latest run,
 * the pure mapping from their JSON, and the handlers. Deno-free so vitest can import it under Node;
 * index.tsx builds the deps (each runs one SQL statement and returns its `result` column).
 *
 * - Each SQL returns one row with a `result json` column. The distance to the nearest Home area is
 *   worked out here (nearestCentre), never in SQL.
 * - numerics arrive from postgres.js as strings; the mappers turn them into numbers.
 * - Found times: places.created_at, place_activities.updated_at (the table has no created_at),
 *   catalogue_items.created_at, content_items.created_at.
 */

import type { Context } from 'hono'
import { nearestCentre } from '../server/areas.ts'
import { isUuid } from './members.ts'

export type Run = { id: string; startedAt: string }
/** `suggestedByMember`: a Member's suggestion brought this place in (a bestie.catalogue_intake row with route 'member' is linked to it). */
export type ListPlace = { id: string; name: string; areaText: string | null; short: string | null; km: number | null; activities: string[]; foundAt: string; runId: string | null; suggestedByMember: boolean }
export type ListActivity = { placeId: string; itemId: string; placeName: string; title: string; priceMinAed: number; priceMaxAed: number; durationMin: number | null; foundAt: string; runId: string | null }
export type ListEvent = { id: string; title: string; timeNote: string | null; endsOn: string | null; sourceUrl: string | null; placeId: string | null; placeName: string | null; foundAt: string; runId: string | null }
export type ListContent = { id: string; title: string; kind: 'Video' | 'Podcast' | 'Recipe' | 'Other'; url: string; heldBecause: string | null; foundAt: string }
export type ReviewList = { total: number; places: ListPlace[]; activities: ListActivity[]; events: ListEvent[]; content: ListContent[]; runs: Run[] }
export type CardActivity = { itemId: string; title: string; status: 'pending' | 'approved' | 'rejected'; priceMinAed: number; priceMaxAed: number; durationMin: number | null; priceSource: string | null }
/** `source`: where the place came from ('google', 'overture', 'manual', ...); only a Google place has a live Google answer. */
export type PlaceCard = { id: string; name: string; status: string; source: string; areaText: string | null; website: string | null; listingUrl: string | null; openingHours: unknown; position: { lat: number; lng: number } | null; nearest: { area: string; short: string; km: number } | null; activities: CardActivity[]; signals: { id: string; kind: string; text: string; evidenceUrl: string }[] }
/** `stoppedByError`: the run recorded an error (never the error's text). A failed run without one read no source. */
export type LatestRun = { id: string; status: 'running' | 'done' | 'failed' | 'undone'; startedAt: string; finishedAt: string | null; counts: unknown; sources: unknown; waitingNow: number; changesNow: number; undoneAt: string | null; stoppedByError: boolean }

// ---------- SQL ----------

/** What is waiting for Ren: places, activities of approved places, events, held content; oldest first. */
export const REVIEW_SQL = `with p as (
  select pl.id, pl.name, pl.area, pl.lat, pl.lng, pl.created_at, pl.run_id,
    exists (select 1 from bestie.catalogue_intake ik where ik.place_id = pl.id and ik.route = 'member') as suggested_by_member,
    coalesce((select json_agg(ci.title order by ci.title)
      from bestie.place_activities pa join bestie.catalogue_items ci on ci.id = pa.catalogue_item_id
      where pa.place_id = pl.id and pa.status = 'pending'), '[]'::json) as activities
  from bestie.places pl
  where pl.status = 'pending'
), a as (
  select pa.place_id, pa.catalogue_item_id, pl.name as place_name, ci.title, pa.price_min_aed, pa.price_max_aed,
    pa.duration_min, pa.updated_at, pa.run_id
  from bestie.place_activities pa
  join bestie.places pl on pl.id = pa.place_id and pl.status = 'approved'
  join bestie.catalogue_items ci on ci.id = pa.catalogue_item_id
  where pa.status = 'pending'
), e as (
  select ci.id, ci.title, ci.time_note, ci.ends_on, ci.source_url, ci.place_id, pl.name as place_name, ci.created_at, ci.run_id
  from bestie.catalogue_items ci
  left join bestie.places pl on pl.id = ci.place_id
  where ci.status = 'pending' and (ci.ends_on is null or ci.ends_on >= (now() at time zone 'Asia/Dubai')::date)
), c as (
  select id, title, source, url, screen_reason, created_at
  from bestie.content_items
  where screen = 'held'
), r as (
  select id, started_at from bestie.catalogue_runs
  where id in (select run_id from p union select run_id from a union select run_id from e)
)
select json_build_object(
  'places', coalesce((select json_agg(json_build_object(
      'id', p.id, 'name', p.name, 'areaText', p.area, 'lat', p.lat, 'lng', p.lng,
      'activities', p.activities, 'foundAt', p.created_at, 'runId', p.run_id,
      'suggestedByMember', p.suggested_by_member) order by p.created_at, p.id) from p), '[]'::json),
  'activities', coalesce((select json_agg(json_build_object(
      'placeId', a.place_id, 'itemId', a.catalogue_item_id, 'placeName', a.place_name, 'title', a.title,
      'priceMinAed', a.price_min_aed, 'priceMaxAed', a.price_max_aed, 'durationMin', a.duration_min,
      'foundAt', a.updated_at, 'runId', a.run_id) order by a.updated_at, a.place_id, a.catalogue_item_id) from a), '[]'::json),
  'events', coalesce((select json_agg(json_build_object(
      'id', e.id, 'title', e.title, 'timeNote', e.time_note, 'endsOn', e.ends_on::text, 'sourceUrl', e.source_url,
      'placeId', e.place_id, 'placeName', e.place_name, 'foundAt', e.created_at, 'runId', e.run_id) order by e.created_at, e.id) from e), '[]'::json),
  'content', coalesce((select json_agg(json_build_object(
      'id', c.id, 'title', c.title, 'source', c.source, 'url', c.url, 'heldBecause', c.screen_reason,
      'foundAt', c.created_at) order by c.created_at, c.id) from c), '[]'::json),
  'runs', coalesce((select json_agg(json_build_object('id', r.id, 'startedAt', r.started_at) order by r.started_at, r.id) from r), '[]'::json)
) as result`

/** One place with all its activities and signals. $1::uuid = the place. No row when there is no such place. */
export const PLACE_CARD_SQL = `select json_build_object(
  'id', pl.id, 'name', pl.name, 'status', pl.status, 'source', pl.source, 'areaText', pl.area, 'website', pl.website,
  'listingUrl', pl.source_url, 'openingHours', pl.opening_hours, 'lat', pl.lat, 'lng', pl.lng,
  'activities', coalesce((select json_agg(json_build_object(
      'itemId', pa.catalogue_item_id, 'title', ci.title, 'status', pa.status, 'priceMinAed', pa.price_min_aed,
      'priceMaxAed', pa.price_max_aed, 'durationMin', pa.duration_min, 'priceSource', pa.evidence_url)
      order by ci.title, pa.catalogue_item_id)
    from bestie.place_activities pa join bestie.catalogue_items ci on ci.id = pa.catalogue_item_id
    where pa.place_id = pl.id), '[]'::json),
  'signals', coalesce((select json_agg(json_build_object(
      'id', s.id, 'kind', s.kind, 'text', s.text, 'evidenceUrl', s.evidence_url) order by s.created_at, s.id)
    from bestie.place_signals s where s.place_id = pl.id), '[]'::json)
) as result
from bestie.places pl
where pl.id = $1::uuid`

/**
 * The newest run. waitingNow = its finds still waiting as Ren sees them (pending places, pending activities of approved places, pending events); changesNow = the
 * changes it made to existing places; undoneAt = catalogue_runs.undone_at. No row when
 * no run has happened.
 */
export const LATEST_RUN_SQL = `select json_build_object(
  'id', r.id, 'status', r.status, 'startedAt', r.started_at, 'finishedAt', r.finished_at, 'counts', r.counts, 'sources', r.sources,
  'stoppedByError', r.error is not null,
  'waitingNow',
    (select count(*) from bestie.places where run_id = r.id and status = 'pending')
    + (select count(*) from bestie.place_activities pa join bestie.places pl on pl.id = pa.place_id
        where pa.run_id = r.id and pa.status = 'pending' and pl.status = 'approved')
    + (select count(*) from bestie.catalogue_items where run_id = r.id and status = 'pending'
        and (ends_on is null or ends_on >= (now() at time zone 'Asia/Dubai')::date)),
  'changesNow', (select count(*) from bestie.catalogue_changes where run_id = r.id),
  'undoneAt', r.undone_at
) as result
from bestie.catalogue_runs r
order by r.started_at desc, r.id desc
limit 1`

// ---------- mapping ----------

const num = (v: unknown): number => Number(v)
const numOrNull = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v))
const text = (v: unknown): string | null => (typeof v === 'string' ? v : null)
const rec = (v: unknown): Record<string, unknown> =>
  (v && typeof v === 'object' && !Array.isArray(v) ? v : {}) as Record<string, unknown>
const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.map(rec) : [])

function nearestOf(lat: unknown, lng: unknown) {
  const la = numOrNull(lat)
  const ln = numOrNull(lng)
  return la === null || ln === null || !Number.isFinite(la) || !Number.isFinite(ln) ? null : nearestCentre({ lat: la, lng: ln })
}

function kindOf(source: unknown): ListContent['kind'] {
  switch (source) {
    case 'youtube': return 'Video'
    case 'podcast_index': case 'apple_podcasts': return 'Podcast'
    case 'recipe_api': return 'Recipe'
    default: return 'Other'
  }
}

export function reviewFrom(json: unknown): ReviewList {
  const j = rec(json)
  const places: ListPlace[] = list(j.places).map((p) => {
    const n = nearestOf(p.lat, p.lng)
    return {
      id: String(p.id), name: String(p.name), areaText: text(p.areaText), short: n?.short ?? null, km: n?.km ?? null,
      activities: Array.isArray(p.activities) ? p.activities.map(String) : [], foundAt: String(p.foundAt), runId: text(p.runId),
      suggestedByMember: p.suggestedByMember === true,
    }
  })
  const activities: ListActivity[] = list(j.activities).map((a) => ({
    placeId: String(a.placeId), itemId: String(a.itemId), placeName: String(a.placeName), title: String(a.title),
    priceMinAed: num(a.priceMinAed), priceMaxAed: num(a.priceMaxAed), durationMin: numOrNull(a.durationMin),
    foundAt: String(a.foundAt), runId: text(a.runId),
  }))
  const events: ListEvent[] = list(j.events).map((e) => ({
    id: String(e.id), title: String(e.title), timeNote: text(e.timeNote), endsOn: text(e.endsOn), sourceUrl: text(e.sourceUrl),
    placeId: text(e.placeId), placeName: text(e.placeName), foundAt: String(e.foundAt), runId: text(e.runId),
  }))
  const content: ListContent[] = list(j.content).map((c) => ({
    id: String(c.id), title: String(c.title), kind: kindOf(c.source), url: String(c.url), heldBecause: text(c.heldBecause),
    foundAt: String(c.foundAt),
  }))
  const runs: Run[] = list(j.runs).map((r) => ({ id: String(r.id), startedAt: String(r.startedAt) }))
  return { total: places.length + activities.length + events.length + content.length, places, activities, events, content, runs }
}

export function placeCardFrom(json: unknown): PlaceCard | null {
  if (!json || typeof json !== 'object') return null
  const j = rec(json)
  const lat = numOrNull(j.lat)
  const lng = numOrNull(j.lng)
  const position = lat === null || lng === null || !Number.isFinite(lat) || !Number.isFinite(lng) ? null : { lat, lng }
  return {
    id: String(j.id), name: String(j.name), status: String(j.status), source: text(j.source) ?? 'google', areaText: text(j.areaText), website: text(j.website),
    listingUrl: text(j.listingUrl), openingHours: j.openingHours ?? null, position, nearest: position ? nearestCentre(position) : null,
    activities: list(j.activities).map((a) => ({
      itemId: String(a.itemId), title: String(a.title), status: a.status as CardActivity['status'],
      priceMinAed: num(a.priceMinAed), priceMaxAed: num(a.priceMaxAed), durationMin: numOrNull(a.durationMin),
      priceSource: text(a.priceSource),
    })),
    signals: list(j.signals).map((s) => ({ id: String(s.id), kind: String(s.kind), text: String(s.text), evidenceUrl: String(s.evidenceUrl) })),
  }
}

export function latestRunFrom(json: unknown): LatestRun | null {
  if (!json || typeof json !== 'object') return null
  const j = rec(json)
  return {
    id: String(j.id), status: j.status as LatestRun['status'], startedAt: String(j.startedAt), finishedAt: text(j.finishedAt),
    counts: j.counts, sources: j.sources, waitingNow: num(j.waitingNow), changesNow: num(j.changesNow), undoneAt: text(j.undoneAt),
    stoppedByError: j.stoppedByError === true,
  }
}

// ---------- handlers ----------

export interface CatalogueReadDeps {
  /** Runs REVIEW_SQL; returns its `result`. */
  review(): Promise<unknown>
  /** Runs PLACE_CARD_SQL with the id; returns its `result`, or null when there is no such place. */
  placeCard(id: string): Promise<unknown>
  /** Runs LATEST_RUN_SQL; returns its `result`, or null when no run has happened. */
  latestRun(): Promise<unknown>
}

const GONE = "That's no longer here."
const failed = (c: Context, what: string, err: unknown) => {
  console.error(`admin/catalogueRead: ${what} failed`, (err as { message?: string } | null)?.message)
  return c.json({ problem: 'Something went wrong. Try again.' }, 500)
}
const gone = (c: Context) => c.json({ problem: GONE }, 404)

export async function getReview(c: Context, deps: CatalogueReadDeps): Promise<Response> {
  try { return c.json({ data: reviewFrom(await deps.review()) }, 200) } catch (err) { return failed(c, 'review', err) }
}

export async function getPlaceCard(c: Context, deps: CatalogueReadDeps): Promise<Response> {
  const id = c.req.param('placeId') ?? ''
  if (!isUuid(id)) return gone(c)
  try {
    const card = placeCardFrom(await deps.placeCard(id))
    return card ? c.json({ data: card }, 200) : gone(c)
  } catch (err) { return failed(c, 'place card', err) }
}

export async function getLatestRun(c: Context, deps: CatalogueReadDeps): Promise<Response> {
  try {
    return c.json({ data: latestRunFrom(await deps.latestRun()) }, 200) // null: a catalogue that has never run
  } catch (err) { return failed(c, 'latest run', err) }
}
