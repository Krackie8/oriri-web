/**
 * The sweep door's intake queue: the monthly Overture import, taking the next rows for a run, and dropping a row the
 * run can't use. Machine-facing (only the cloud task calls them, behind sweepAuth), so plain error words are fine.
 * Deno-free so vitest can import it under Node; index.tsx builds the deps (one SQL statement each, as service_role).
 *
 * - The import goes through bestie.intake_upsert_overture, which skips what it can't queue (no site, no position,
 *   confidence under 0.5); the door refuses only a body of the wrong shape or over 500 places.
 * - A taken row's position is never sent to the task: the place's position comes from the intake row in SQL.
 */

import type { Context } from 'hono'
import { isUuid } from './members.ts'

export type IntakeRoute = 'overture' | 'ren' | 'member'
export type IntakeItem = {
  intakeId: string
  route: IntakeRoute
  name: string | null
  website: string | null
  area: string | null
  overtureCategory: string | null
  pillar: string | null
  note: string | null
}
export type OverturePlace = {
  overtureId: string
  name: string
  website: string | null
  lat: number
  lng: number
  category: string | null
  confidence: number
}
export type DropResult = 'dropped' | 'notTaken'

export interface SweepIntakeDeps {
  /** How many rows the import inserted. */
  upsertOverture(places: OverturePlace[]): Promise<number>
  /** Takes up to `limit` rows for the run (none when the run is not running). */
  next(runId: string, limit: number): Promise<IntakeItem[]>
  drop(runId: string, intakeId: string, reason: string): Promise<DropResult>
}

export const MAX_IMPORT = 500
export const MAX_NEXT = 25
const MAX_REASON = 200
const MAX_TEXT = 500

// ---------- SQL ----------

// $1 is JSON text. `::text::jsonb`, not `::jsonb`: postgres.js would encode a string given as jsonb a second time.
export const INTAKE_UPSERT_SQL = 'select bestie.intake_upsert_overture($1::text::jsonb) as inserted'

/**
 * $1 run, $2 limit. Rows are taken only for a running run: intake_take is called once per run row that passes the
 * filter (a lateral call on the one row with that id and status), so a closed or unknown run takes nothing.
 */
export const INTAKE_NEXT_SQL = `select q.id, q.route, q.name, q.website, q.area, q.overture_category, q.pillar, q.note
from bestie.catalogue_runs r
cross join lateral bestie.intake_take(r.id, $2::int) q
where r.id = $1::uuid and r.status = 'running'`

/** $1 run, $2 row, $3 reason. One result word. */
export const INTAKE_DROP_SQL = 'select bestie.intake_drop($1::uuid, $2::uuid, $3) as result'

const ROUTES: readonly string[] = ['overture', 'ren', 'member']
const str = (v: unknown): string | null => (typeof v === 'string' ? v : null)

export function intakeItemsFrom(rows: unknown): IntakeItem[] {
  if (!Array.isArray(rows)) return []
  const out: IntakeItem[] = []
  for (const raw of rows) {
    const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
    if (typeof r.id !== 'string' || typeof r.route !== 'string' || !ROUTES.includes(r.route)) continue
    out.push({
      intakeId: r.id,
      route: r.route as IntakeRoute,
      name: str(r.name),
      website: str(r.website),
      area: str(r.area),
      overtureCategory: str(r.overture_category),
      pillar: str(r.pillar),
      note: str(r.note),
    })
  }
  return out
}

export function dropResultFrom(v: unknown): DropResult {
  if (v === 'dropped' || v === 'notTaken') return v
  throw new Error('the drop gave no result')
}

// ---------- validation ----------

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const optStr = (v: unknown): v is string | null | undefined => v === undefined || v === null || (typeof v === 'string' && v.length <= MAX_TEXT)

/** The import's places, or the first problem in plain words. */
export function parseImport(body: unknown): OverturePlace[] | string {
  const list = body && typeof body === 'object' ? (body as { places?: unknown }).places : undefined
  if (!Array.isArray(list)) return 'places must be a list'
  if (list.length > MAX_IMPORT) return `Send at most ${MAX_IMPORT} places at a time`
  const out: OverturePlace[] = []
  for (const [i, raw] of list.entries()) {
    const at = `places[${i}]`
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return `${at} must be an object`
    const p = raw as Record<string, unknown>
    if (typeof p.overtureId !== 'string' || !p.overtureId.trim() || p.overtureId.length > 100) return `${at}.overtureId is needed`
    if (typeof p.name !== 'string' || !p.name.trim() || p.name.length > 200) return `${at}.name must be 1 to 200 characters`
    if (!optStr(p.website) || (typeof p.website === 'string' && !/^https?:\/\/\S+$/i.test(p.website))) return `${at}.website must be an http(s) link`
    if (!isNum(p.lat) || p.lat < -90 || p.lat > 90) return `${at}.lat must be a number`
    if (!isNum(p.lng) || p.lng < -180 || p.lng > 180) return `${at}.lng must be a number`
    if (!optStr(p.category)) return `${at}.category must be text`
    if (!isNum(p.confidence) || p.confidence < 0 || p.confidence > 1) return `${at}.confidence must be 0 to 1`
    out.push({
      overtureId: p.overtureId,
      name: p.name,
      website: typeof p.website === 'string' ? p.website : null,
      lat: p.lat,
      lng: p.lng,
      category: typeof p.category === 'string' ? p.category : null,
      confidence: p.confidence,
    })
  }
  return out
}

// ---------- handlers (the caller has already passed sweepAuth) ----------

const readJson = (c: Context) => c.req.json().catch(() => null)
const failed = (c: Context, what: string, err: unknown, words: string) => {
  console.error(`admin/sweep/intake${what}: failed`, (err as { message?: string } | null)?.message)
  return c.json({ error: words }, 500)
}

export async function postIntake(c: Context, deps: Pick<SweepIntakeDeps, 'upsertOverture'>): Promise<Response> {
  const places = parseImport(await readJson(c))
  if (typeof places === 'string') return c.json({ error: places }, 400)
  try {
    return c.json({ inserted: places.length ? await deps.upsertOverture(places) : 0 })
  } catch (err) {
    return failed(c, '', err, 'Could not store the places')
  }
}

export async function getIntakeNext(c: Context, deps: Pick<SweepIntakeDeps, 'next'>): Promise<Response> {
  const runId = c.req.query('runId') ?? ''
  if (!isUuid(runId)) return c.json({ error: 'runId must be the id of an open run' }, 400)
  const raw = c.req.query('limit')
  let limit = MAX_NEXT
  if (raw !== undefined) {
    limit = /^\d+$/.test(raw) ? Number(raw) : NaN
    if (!Number.isInteger(limit) || limit < 1 || limit > MAX_NEXT) return c.json({ error: `limit must be 1 to ${MAX_NEXT}` }, 400)
  }
  try {
    return c.json({ items: await deps.next(runId, limit) })
  } catch (err) {
    return failed(c, '/next', err, 'Could not take the next places')
  }
}

export async function dropIntake(c: Context, deps: Pick<SweepIntakeDeps, 'drop'>): Promise<Response> {
  const id = c.req.param('id') ?? ''
  if (!isUuid(id)) return c.json({ error: 'Not found' }, 404)
  const body = await readJson(c)
  const b = (body && typeof body === 'object' ? body : {}) as { runId?: unknown; reason?: unknown }
  if (typeof b.runId !== 'string' || !isUuid(b.runId)) return c.json({ error: 'runId must be the id of an open run' }, 400)
  const reason = typeof b.reason === 'string' ? b.reason.trim() : ''
  if (!reason || reason.length > MAX_REASON) return c.json({ error: `reason must be 1 to ${MAX_REASON} characters` }, 400)
  try {
    return c.json({ result: await deps.drop(b.runId, id, reason) })
  } catch (err) {
    return failed(c, '/drop', err, 'Could not drop the place')
  }
}
