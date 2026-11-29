/**
 * The sweep door's finds: a place find and an event find from the weekly cloud task. Machine-facing, so
 * plain words are fine. Deno-free so vitest can import it under Node; index.tsx builds the deps.
 *
 * A place find goes: validate -> cheap SQL pre-check (run open, under the cap, activities known, a
 * place to eat not too dear) -> Google match -> bestie.sweep_add_place, which checks the run and the
 * cap again under the run's lock. A capped or closed run never spends a Google call.
 *
 * - "Stored finds" are counted in SQL (bestie.sweep_run_finds): this run's places and events, plus the
 *   places of earlier runs that got a new pending activity from this run. `known` never counts.
 * - An event is written without Google: it links to a place when its venue name matches one place's
 *   normalised name (the one normaliser in sweepRuns.ts).
 */

import type { Context } from 'hono'
import { PRICE_ORDER, PRICE_RANGE } from './catalogue.ts'
import { matchPlace } from './googleMatch.ts'
import { dubaiDate } from './overview.ts'
import { isUuid } from './members.ts'
import { normaliseName } from './sweepRuns.ts'

export type PlaceFind = {
  runId: string
  name: string
  area: string
  website?: string
  sourceUrl: string
  activities: { slug: string; priceMinAed: number; priceMaxAed: number; durationMin?: number; priceSource: string }[]
  signals?: { kind: 'women_friendly' | 'menu_fit' | 'ambience'; text: string; evidenceUrl: string }[]
  openingHours?: unknown
  mealCheapestFitAed?: number
}
export type Pillar = 'move' | 'meal' | 'mindset' | 'meet_up'
export type Energy = 'low' | 'steady' | 'high'
export type EventFind = {
  runId: string
  title: string
  timeNote?: string
  endsOn: string
  sourceUrl: string
  venueName?: string
  pillars: Pillar[]
  kind: string
  energyFit: Energy[]
  intensity: 1 | 2 | 3
  durationMin: number
  costAed: number
}
export type Refusal = 'invalid' | 'noGoogleMatch' | 'mealTooDear' | 'noPrice' | 'unknownActivity' | 'paused' | 'runNotOpen'
export type FindResult = 'added' | 'known' | 'capped' | { refused: Refusal; problem?: string }

/** What the cheap SQL pre-check says: is the run open, how many finds it holds, and the pillars of the slugs it knows. */
export type Precheck = { open: boolean; stored: number; activities: { slug: string; pillars: string[] }[] }
export type WriteResult = 'added' | 'known' | 'capped' | 'runNotOpen' | 'unknownActivity'

export type PlaceWrite = PlaceFind & { placeId: string; lat: number; lng: number }
export type EventWrite = EventFind & { placeId: string | null }

export interface SweepFindsDeps {
  precheck(runId: string, slugs: string[]): Promise<Precheck>
  addPlace(w: PlaceWrite): Promise<WriteResult>
  /** Places an event's venue may be linked to: approved or pending. */
  venues(): Promise<{ id: string; name: string }[]>
  addEvent(w: EventWrite): Promise<WriteResult>
  google: {
    key: string | null
    fetch: typeof fetch
    reserve(kind: 'search', n: number, cap: number): Promise<boolean>
  }
  now(): Date
}

export const MAX_FINDS = 30

/**
 * The listing sites whose terms and robots.txt were read and allow automated reading (docs/sweep/sources.md,
 * verdict `enabled`), keyed as in SOURCE_NAMES. A find whose sourceUrl host is not on this list is refused.
 * Add a key here only after its row in sources.md says `enabled`.
 */
export const ENABLED_SOURCE_HOSTS: Record<string, string[]> = {
  privilee: ['privilee.ae'],
  wellbeingvoice: ['thewellbeingvoice.com'],
}

/** True when the link's host (minus a leading www.) is an enabled host or a subdomain of one. */
export function sourceEnabled(url: string): boolean {
  let host: string
  try {
    host = new URL(url).hostname.toLowerCase().replace(/^www\./, '')
  } catch {
    return false
  }
  return Object.values(ENABLED_SOURCE_HOSTS).some((hosts) => hosts.some((h) => host === h || host.endsWith(`.${h}`)))
}
const NOT_ENABLED = "That source isn't enabled"
export const MEAL_CAP_AED = 300

// ---------- SQL ----------

/** $1 run, $2 the slugs asked about. One row with a `result` json column. */
export const PRECHECK_SQL = `select json_build_object(
  'open', exists (select 1 from bestie.catalogue_runs where id = $1::uuid and status = 'running'),
  'stored', bestie.sweep_run_finds($1::uuid),
  'activities', coalesce((select json_agg(json_build_object('slug', ci.slug, 'pillars', ci.pillars))
    from bestie.catalogue_items ci where ci.slug = any($2::text[])), '[]'::json)
) as result`
// $1 is JSON text. `::text::jsonb`, not `::jsonb`: postgres.js would encode a string given as jsonb a second time, into a JSON string.
export const ADD_PLACE_SQL = 'select bestie.sweep_add_place($1::text::jsonb) as result'
export const ADD_EVENT_SQL = 'select bestie.sweep_add_event($1::text::jsonb) as result'
export const VENUES_SQL = `select id, name from bestie.places where status in ('approved', 'pending')`

export function precheckFrom(row: unknown): Precheck {
  const r = (row && typeof row === 'object' ? row : {}) as Record<string, unknown>
  const acts = Array.isArray(r.activities) ? r.activities : []
  return {
    open: r.open === true,
    stored: Number(r.stored) || 0,
    activities: acts.map((a) => {
      const x = (a && typeof a === 'object' ? a : {}) as Record<string, unknown>
      return { slug: String(x.slug), pillars: Array.isArray(x.pillars) ? x.pillars.map(String) : [] }
    }),
  }
}

const WRITE_WORDS: readonly string[] = ['added', 'known', 'capped', 'runNotOpen', 'unknownActivity']
export function writeResultFrom(v: unknown): WriteResult {
  if (typeof v === 'string' && WRITE_WORDS.includes(v)) return v as WriteResult
  throw new Error('the find write gave no result')
}

// ---------- validation ----------

export class Bad extends Error {}
export const bad = (problem: string): never => { throw new Bad(problem) }

const MAX_URL = 500
const MAX_ACTIVITIES = 10
const MAX_SIGNALS = 6
const MAX_DURATION_MIN = 1440
const PILLARS: readonly string[] = ['move', 'meal', 'mindset', 'meet_up']
const ENERGIES: readonly string[] = ['low', 'steady', 'high']
const SIGNAL_KINDS: readonly string[] = ['women_friendly', 'menu_fit', 'ambience']

export const rec = (v: unknown): Record<string, unknown> =>
  (v && typeof v === 'object' && !Array.isArray(v) ? v : bad('Send the find as a JSON object')) as Record<string, unknown>
export const given = (v: unknown) => v !== undefined && v !== null

export function text(v: unknown, what: string, max: number): string {
  if (typeof v !== 'string' || !v.trim()) return bad(`${what} is needed`)
  const s = v.trim()
  if (s.length > max) bad(`${what} must be ${max} characters or fewer`)
  return s
}
function optText(v: unknown, what: string, max: number): string | undefined {
  return given(v) && v !== '' ? text(v, what, max) : undefined
}
export function https(v: unknown, what: string): string {
  const s = text(v, what, MAX_URL)
  try {
    if (new URL(s).protocol === 'https:' && /^https:\/\/\S+$/i.test(s)) return s
  } catch { /* falls through */ }
  return bad(`${what} must be an https link`)
}
export function money(v: unknown, what: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 5000) return bad(`${what}: ${PRICE_RANGE}`)
  return v
}
export function minutes(v: unknown, what: string): number {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 1 || v > MAX_DURATION_MIN) {
    return bad(`${what} must be a whole number of minutes, 1 to ${MAX_DURATION_MIN}`)
  }
  return v
}
export function runId(v: unknown): string {
  return typeof v === 'string' && isUuid(v) ? v : bad('runId must be the id of an open run')
}

/**
 * Opening hours have one shape everywhere: { weekdayDescriptions: string[] }, 1 to 7 lines of 1 to 80 characters
 * (a refresh later adds Google's periods). Any other shape is dropped, and the find is still accepted.
 */
export function cleanHours(v: unknown): { weekdayDescriptions: string[] } | null {
  const d = v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>).weekdayDescriptions : undefined
  if (!Array.isArray(d) || d.length < 1 || d.length > 7) return null
  if (!d.every((x) => typeof x === 'string' && x.length >= 1 && x.length <= 80)) return null
  return { weekdayDescriptions: d as string[] }
}

/** The find, or the first problem in plain words. */
export function parsePlaceFind(body: unknown): PlaceFind | string {
  try {
    const b = rec(body)
    const out: PlaceFind = {
      runId: runId(b.runId),
      name: text(b.name, 'name', 200),
      area: text(b.area, 'area', 200),
      sourceUrl: https(b.sourceUrl, 'sourceUrl'),
      activities: [],
    }
    if (given(b.website) && b.website !== '') out.website = https(b.website, 'website')
    if (!Array.isArray(b.activities) || b.activities.length === 0) bad('activities needs at least one activity')
    if ((b.activities as unknown[]).length > MAX_ACTIVITIES) bad(`Send at most ${MAX_ACTIVITIES} activities`)
    const seen = new Set<string>()
    for (const raw of b.activities as unknown[]) {
      const a = rec(raw)
      const slug = text(a.slug, 'slug', 100)
      if (seen.has(slug)) bad(`${slug} is listed twice`)
      seen.add(slug)
      const priceMinAed = money(a.priceMinAed, 'priceMinAed')
      const priceMaxAed = money(a.priceMaxAed, 'priceMaxAed')
      if (priceMinAed > priceMaxAed) bad(PRICE_ORDER)
      const act: PlaceFind['activities'][number] = { slug, priceMinAed, priceMaxAed, priceSource: https(a.priceSource, 'priceSource') }
      if (given(a.durationMin)) act.durationMin = minutes(a.durationMin, 'durationMin')
      out.activities.push(act)
    }
    if (given(b.signals)) {
      if (!Array.isArray(b.signals) || b.signals.length > MAX_SIGNALS) bad(`signals must be a list of at most ${MAX_SIGNALS}`)
      out.signals = (b.signals as unknown[]).map((raw) => {
        const s = rec(raw)
        if (typeof s.kind !== 'string' || !SIGNAL_KINDS.includes(s.kind)) bad('A signal kind must be women_friendly, menu_fit or ambience')
        return { kind: s.kind as 'women_friendly', text: text(s.text, 'A signal text', 140), evidenceUrl: https(s.evidenceUrl, 'A signal evidenceUrl') }
      })
    }
    const hours = cleanHours(b.openingHours)
    if (hours) out.openingHours = hours
    if (given(b.mealCheapestFitAed)) out.mealCheapestFitAed = money(b.mealCheapestFitAed, 'mealCheapestFitAed')
    return out
  } catch (e) {
    if (e instanceof Bad) return e.message
    throw e
  }
}

function realDate(v: unknown): string {
  const s = typeof v === 'string' ? v.trim() : ''
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  if (!m) return bad('endsOn must be a date like 2026-12-31')
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]))
  if (d.getUTCFullYear() !== +m[1] || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) bad('endsOn must be a real date')
  return s
}

/** The find, 'noPrice' when it is fine but for a missing costAed, or the first problem in plain words. */
export function parseEventFind(body: unknown, today: string): EventFind | 'noPrice' | string {
  try {
    const b = rec(body)
    const endsOn = realDate(b.endsOn)
    if (endsOn < today) bad('That event has already ended')
    if (!Array.isArray(b.pillars) || b.pillars.length < 1 || b.pillars.length > 2 || !b.pillars.every((p) => typeof p === 'string' && PILLARS.includes(p))) {
      bad('pillars must be one or two of move, meal, mindset, meet_up')
    }
    if (new Set(b.pillars as string[]).size !== (b.pillars as unknown[]).length) bad('pillars lists one twice')
    if (!Array.isArray(b.energyFit) || b.energyFit.length < 1 || !b.energyFit.every((e) => typeof e === 'string' && ENERGIES.includes(e))) {
      bad('energyFit must list low, steady or high')
    }
    if (typeof b.intensity !== 'number' || ![1, 2, 3].includes(b.intensity)) bad('intensity must be 1, 2 or 3')
    const out: EventFind = {
      runId: runId(b.runId),
      title: text(b.title, 'title', 200),
      endsOn,
      sourceUrl: https(b.sourceUrl, 'sourceUrl'),
      pillars: b.pillars as Pillar[],
      kind: text(b.kind, 'kind', 40),
      energyFit: [...new Set(b.energyFit as Energy[])],
      intensity: b.intensity as 1 | 2 | 3,
      durationMin: minutes(b.durationMin, 'durationMin'),
      costAed: 0,
    }
    const timeNote = optText(b.timeNote, 'timeNote', 60)
    if (timeNote) out.timeNote = timeNote
    const venueName = optText(b.venueName, 'venueName', 200)
    if (venueName) out.venueName = venueName
    if (!given(b.costAed)) return 'noPrice'
    out.costAed = money(b.costAed, 'costAed')
    return out
  } catch (e) {
    if (e instanceof Bad) return e.message
    throw e
  }
}

/** The one place an event's venue name matches (by the shared normaliser), or null when none or several do. */
export function placeIdFor(venueName: string | undefined, rows: { id: string; name: string }[]): string | null {
  const n = venueName ? normaliseName(venueName) : ''
  if (!n) return null
  const ids = [...new Set(rows.filter((r) => normaliseName(r.name) === n).map((r) => r.id))]
  return ids.length === 1 ? ids[0] : null
}

// ---------- handlers (the caller has already passed sweepAuth) ----------

const refused = (refused: Refusal, problem?: string): { result: FindResult } => ({ result: problem ? { refused, problem } : { refused } })
const readJson = (c: Context) => c.req.json().catch(() => null)
const failed = (c: Context, what: string, err: unknown) => {
  console.error(`admin/sweep/${what}: failed`, (err as { message?: string } | null)?.message)
  return c.json({ error: 'Could not store the find' }, 500)
}

export async function postPlaceFind(c: Context, deps: SweepFindsDeps): Promise<Response> {
  const find = parsePlaceFind(await readJson(c))
  if (typeof find === 'string') return c.json(refused('invalid', find))
  if (!sourceEnabled(find.sourceUrl)) return c.json(refused('invalid', NOT_ENABLED))
  try {
    const slugs = find.activities.map((a) => a.slug)
    const pre = await deps.precheck(find.runId, slugs)
    if (!pre.open) return c.json(refused('runNotOpen'))
    if (pre.stored >= MAX_FINDS) return c.json({ result: 'capped' satisfies FindResult })
    const known = new Map(pre.activities.map((a) => [a.slug, a.pillars]))
    const unknown = slugs.find((s) => !known.has(s))
    if (unknown) return c.json(refused('unknownActivity', `${unknown} is not one of the activities`))
    const toEat = slugs.some((s) => known.get(s)?.includes('meal'))
    if (toEat && !(find.mealCheapestFitAed !== undefined && find.mealCheapestFitAed <= MEAL_CAP_AED)) {
      return c.json(refused('mealTooDear', `A place to eat needs a dish at AED ${MEAL_CAP_AED} or less per person`))
    }

    const { key } = deps.google
    if (!key) return c.json({ error: 'Google is not connected' }, 502)
    const match = await matchPlace({ name: find.name, area: find.area }, key, deps.google.fetch, deps.google.reserve)
    if (match === 'paused') return c.json(refused('paused', 'The Google search allowance for this month is used up'))
    if (match === 'unavailable') return c.json({ error: 'Google could not be reached' }, 502)
    if (match === 'noMatch') return c.json(refused('noGoogleMatch', 'No Dubai place on Google matches that name'))

    const written = await deps.addPlace({ ...find, placeId: match.placeId, lat: match.lat, lng: match.lng })
    if (written === 'runNotOpen') return c.json(refused('runNotOpen'))
    if (written === 'unknownActivity') return c.json(refused('unknownActivity'))
    return c.json({ result: written satisfies FindResult })
  } catch (err) {
    return failed(c, 'places', err)
  }
}

export async function postEventFind(c: Context, deps: SweepFindsDeps): Promise<Response> {
  const find = parseEventFind(await readJson(c), dubaiDate(deps.now()))
  if (find === 'noPrice') return c.json(refused('noPrice', 'costAed is needed; use 0 for a free event'))
  if (typeof find === 'string') return c.json(refused('invalid', find))
  if (!sourceEnabled(find.sourceUrl)) return c.json(refused('invalid', NOT_ENABLED))
  try {
    const pre = await deps.precheck(find.runId, [])
    if (!pre.open) return c.json(refused('runNotOpen'))
    if (pre.stored >= MAX_FINDS) return c.json({ result: 'capped' satisfies FindResult })
    const placeId = find.venueName ? placeIdFor(find.venueName, await deps.venues()) : null
    const written = await deps.addEvent({ ...find, placeId })
    if (written === 'runNotOpen') return c.json(refused('runNotOpen'))
    if (written === 'unknownActivity') return c.json(refused('unknownActivity'))
    return c.json({ result: written satisfies FindResult })
  } catch (err) {
    return failed(c, 'events', err)
  }
}
