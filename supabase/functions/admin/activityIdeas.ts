/**
 * "Ideas from Members": what Members add themselves that Bestie does not suggest yet, for Khairul and Ren to choose from.
 * Deno-free so vitest can import it under Node; index.tsx builds the deps (each runs one SQL statement as service_role).
 *
 * - Counted live from bestie.own_activities, so an undone entry or a deleted account leaves by itself.
 * - Only Members whose latest personalisation Consent ("Make Bestie mine") is a yes are counted: the Privacy page promises it.
 * - Totals only. The SQL never selects a Member, her words, her photo or a date, so no answer can carry one.
 * - "Use it" is a lead, not an activity: it still has to be checked, written up and approved before Bestie suggests it.
 */
import type { Context } from 'hono'
import type { AdminUser } from './app.ts'
import { ACTIVITIES } from '../server/activityWords.ts'
import { AREA_SHORT } from '../server/areas.ts'

export type IdeaDecision = 'use' | 'no'
export type Idea = {
  activity: string
  pillar: string
  phrase: string
  times: number
  withSomeone: number
  /** The areas mentioned, by their short names, most first. */
  areas: { area: string; times: number }[]
  decision: IdeaDecision | null
}
/** `missed`: entries with no activity Bestie knows, out of `entries`. A count is all anyone sees of them. */
export type Ideas = { ideas: Idea[]; missed: number; entries: number }

export const IDEAS_SQL = `with counted as (
  select o.activity, o.pillar, o.area, o.with_someone
  from bestie.own_activities o
  where o.undone_at is null
    and (select c.granted from bestie.consents c where c.member_id = o.member_id and c.purpose = 'personalisation'
         order by c.recorded_at desc limit 1)
), areas as (
  select activity, pillar, jsonb_agg(jsonb_build_object('area', area, 'times', n) order by n desc, area) as list
  from (select activity, pillar, area, count(*)::int as n from counted where activity is not null and area is not null group by activity, pillar, area) a
  group by activity, pillar
)
select jsonb_build_object(
  'entries', (select count(*)::int from counted),
  'missed', (select count(*)::int from counted where activity is null),
  'live', (select coalesce(jsonb_agg(slug), '[]') from bestie.catalogue_items where slug is not null and retired_at is null and status = 'approved'),
  'ideas', (select coalesce(jsonb_agg(jsonb_build_object('activity', i.activity, 'pillar', i.pillar, 'times', i.times, 'withSomeone', i.company,
      'areas', coalesce(areas.list, '[]'), 'decision', d.decision) order by i.times desc, i.activity, i.pillar), '[]')
    from (select activity, pillar, count(*)::int as times, count(*) filter (where with_someone)::int as company
          from counted where activity is not null group by activity, pillar) i
    left join areas on areas.activity = i.activity and areas.pillar = i.pillar
    left join bestie.activity_ideas d on d.activity = i.activity and d.pillar = i.pillar)
) as result`

/** $1 activity, $2 pillar, $3 'use' or 'no', $4 who decided. */
export const DECIDE_IDEA_SQL = `insert into bestie.activity_ideas (activity, pillar, decision, decided_by)
values ($1, $2::bestie.pillar, $3, $4::uuid)
on conflict (activity, pillar) do update set decision = excluded.decision, decided_by = excluded.decided_by, decided_at = now()
returning activity`
export const CLEAR_IDEA_SQL = 'delete from bestie.activity_ideas where activity = $1 and pillar = $2::bestie.pillar returning activity'

const PILLARS = ['move', 'meal', 'mindset', 'meet_up']
const KNOWN = new Map(ACTIVITIES.map((a) => [a.key, a]))
const rec = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? v : {}) as Record<string, unknown>
const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.map(rec) : [])
const num = (v: unknown): number => Number(v) || 0

/** What Khairul and Ren see: known activities only, and none that Bestie already suggests. */
export function ideasFrom(raw: unknown): Ideas {
  const r = rec(raw)
  const live = new Set(Array.isArray(r.live) ? r.live.map(String) : [])
  const ideas = list(r.ideas).flatMap((i): Idea[] => {
    const known = KNOWN.get(String(i.activity))
    if (!known || known.slugs.some((s) => live.has(s))) return []
    return [{
      activity: known.key, pillar: String(i.pillar), phrase: known.phrase, times: num(i.times), withSomeone: num(i.withSomeone),
      areas: list(i.areas).map((a) => ({ area: (AREA_SHORT as Record<string, string>)[String(a.area)] ?? String(a.area), times: num(a.times) })),
      decision: i.decision === 'use' || i.decision === 'no' ? i.decision : null,
    }]
  })
  return { ideas, missed: num(r.missed), entries: num(r.entries) }
}

export interface ActivityIdeasDeps {
  /** Runs IDEAS_SQL; returns its one result. */
  ideas(): Promise<unknown>
  /** Stores the decision, or with null takes it back. */
  decide(actor: string, activity: string, pillar: string, decision: IdeaDecision | null): Promise<void>
}

const failed = (c: Context, what: string, err: unknown) => {
  console.error(`admin/activityIdeas: ${what} failed`, (err as { message?: string } | null)?.message)
  return c.json({ problem: 'Something went wrong. Try again.' }, 500)
}

export async function getIdeas(c: Context, deps: ActivityIdeasDeps): Promise<Response> {
  try { return c.json({ data: ideasFrom(await deps.ideas()) }, 200) } catch (err) { return failed(c, 'list', err) }
}

export async function decideIdea(c: Context, deps: ActivityIdeasDeps, user: AdminUser): Promise<Response> {
  const activity = c.req.param('activity') ?? '', pillar = c.req.param('pillar') ?? ''
  const { decision } = rec(await c.req.json().catch(() => null))
  if (!KNOWN.has(activity) || !PILLARS.includes(pillar)) return c.json({ problem: 'That idea is no longer on the list.' }, 404)
  if (decision !== 'use' && decision !== 'no' && decision !== null) return c.json({ problem: 'Choose “Use it” or “Not for Bestie”.' }, 400)
  try {
    await deps.decide(user.id, activity, pillar, decision)
    return c.json({ ok: true }, 200)
  } catch (err) { return failed(c, 'decide', err) }
}
