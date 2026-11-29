/**
 * The sweep door's content refresh: recipes (Spoonacular), podcasts (Podcast Index) and short videos (YouTube).
 * The door fetches the candidates with its own secrets, so no content key ever goes to the cloud task. The task
 * only screens them against the voice rules and posts its verdicts. Machine-facing, so plain words are fine.
 * Deno-free so vitest can import it under Node; index.tsx builds the deps.
 *
 * - Candidates: GET .../content/candidates?runId= answers { candidates, sources }. A source with no key is
 *   `skipped`; one that errors, answers non-2xx or takes over 6 seconds is `failed` and gives no candidates;
 *   the other sources still return. At most 10 per source, none already stored on (source, source_id).
 * - Tickets: each candidate carries a `ticket`, an HMAC-SHA256 over its source, sourceId, url, title, summary,
 *   forSlug and the run's id, keyed from SWEEP_TOKEN. The POST takes only items sent back unchanged with their
 *   ticket, so the task can choose among the door's own candidates but never write a title, link or summary of its own.
 * - Store: POST .../content writes content_items with the run's id. Whatever the task's verdict, an item whose
 *   (ticketed) title or summary has a banned word (whole word or phrase, case-insensitive) is stored `held`.
 *   One bad item refuses the whole POST. Each item answers `added`, `known` (already stored, left alone) or
 *   `held`, in input order. The summary is only for the word check: content_items has no column for it.
 * - Content is not a find: it never counts toward the run's 30. This only lists and stores links; nothing
 *   here rewards or gates viewing.
 */

import type { Context } from 'hono'
import { timedJson } from './googleMatch.ts'
import { isUuid } from './members.ts'
import { normaliseName } from './sweepRuns.ts'
import { tokensMatch } from './sweepAuth.ts'
import { Bad, bad, given, https, minutes, rec, runId, text } from './sweepFinds.ts'

export type ContentSource = 'spoonacular' | 'podcastindex' | 'youtube'
export type SourceStatus = 'ok' | 'skipped' | 'failed'
export type Candidate = { source: ContentSource; sourceId: string; title: string; url: string; durationMin?: number; summary: string; forSlug: string }
/** A candidate as the GET answers it: with the ticket the POST needs. */
export type TicketedCandidate = Candidate & { ticket: string }
export type ContentItem = {
  source: ContentSource; sourceId: string; title: string; url: string; durationMin?: number; summary: string; forSlug: string
  ticket: string; verdict: 'pass' | 'hold'; reason?: string
}
/** What is written: the live `source` word, and the screen the item gets. */
export type StoredItem = {
  source: 'recipe_api' | 'podcast_index' | 'youtube'; sourceId: string; title: string; url: string; durationMin?: number; forSlug: string
  screen: 'passed' | 'held'; reason?: string
}
export type ContentWrite = { runId: string; items: StoredItem[] }
export type ItemResult = 'added' | 'known' | 'held'
export type ContentRefusal = 'invalid' | 'runNotOpen'

export interface SweepContentDeps {
  /** Is the run open, and which of these slugs does the live catalogue have. */
  precheck(runId: string, slugs: string[]): Promise<{ open: boolean; slugs: string[] }>
  /** Of these candidates, the `source|sourceId` keys (live source words) that are already stored. */
  stored(pairs: { source: string; sourceId: string }[]): Promise<Set<string>>
  /** One flag per item, in order: true when it was inserted. 'runNotOpen' when the run closed first. */
  add(w: ContentWrite): Promise<boolean[] | 'runNotOpen'>
  keys: { spoonacular: string | null; podcastKey: string | null; podcastSecret: string | null; youtube: string | null }
  fetch: typeof fetch
  now(): Date
}

export const MAX_ITEMS = 30
export const MAX_PER_SOURCE = 10
const MAX_TITLE = 200
const MAX_SUMMARY = 500
const MAX_REASON = 200

/** The live `content_items.source` check word for each source. */
const DB_SOURCE: Record<ContentSource, StoredItem['source']> = { spoonacular: 'recipe_api', podcastindex: 'podcast_index', youtube: 'youtube' }
const SOURCES: readonly ContentSource[] = ['spoonacular', 'podcastindex', 'youtube']

/** The catalogue slugs each source may fill. Recipes are the four recipe types; the others serve a mindset or move slug. */
const SOURCE_SLUGS: Record<ContentSource, readonly string[]> = {
  spoonacular: ['fridge', 'oats', 'glowbowl', 'smoothiehome'],
  podcastindex: ['podcast', 'teafortwo'],
  youtube: ['stretch', 'matpilates'],
}

/** Search words: the recipe types' titles (as in the catalogue), then fixed words for podcasts and videos. */
const RECIPE_QUERIES = [
  { q: '10-minute veggie omelette', slug: 'fridge' },
  { q: 'Protein overnight oats', slug: 'oats' },
  { q: 'Glow bowl: salmon, greens, avocado', slug: 'glowbowl' },
  { q: 'Iced matcha or berry smoothie', slug: 'smoothiehome' },
]
/** The two named shows (catalogueSeed.ts, engine.ts): each slug gets its own show's episodes, nobody else's. */
const SHOWS = [
  { title: 'The Mel Robbins Podcast', slug: 'podcast' },
  { title: 'Tea for Two', slug: 'teafortwo' },
]
const VIDEO_QUERIES = [
  { q: 'gentle stretch and breathwork', slug: 'stretch' },
  { q: 'mat pilates flow', slug: 'matpilates' },
]

// ---------- the word check ----------

export const BANNED_WORDS: readonly string[] = [
  'diet', 'weight loss', 'lose weight', 'calories', 'fat burn', 'detox', 'cleanse', 'guilt-free', 'clean eating', 'supplement', 'cure', 'skinny', 'slim', 'keto', 'fasting',
]
const WORD = '[\\p{L}\\p{N}]'
const SUFFIXES = 'ed|ing|er|ers|est'
const escapeRe = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/**
 * One token with its everyday forms (Ruling U). `calories` -> calorie, calories; a token ending in e drops it and needs
 * an ending (cleanse, cleansing; cure, cured; lose, losing; a bare stem never matches); any other token takes s/es or an
 * optional doubled last letter plus ed/ing/er/ers/est (diet, dieting, slimming, detoxing). `fasting` takes an s.
 */
function tokenRe(t: string): string {
  if (t === 'fasting') return 'fastings?'
  if (t.endsWith('ies')) return `${escapeRe(t.slice(0, -3))}(?:ie|ies)`
  if (t.endsWith('e')) return `${escapeRe(t.slice(0, -1))}(?:e|es|ed|ing|er|ers)`
  return `${escapeRe(t)}(?:s|es|${escapeRe(t[t.length - 1])}?(?:${SUFFIXES}))?`
}
// Whole words and phrases only: no letter or digit just before or after. A space or hyphen inside a phrase matches either, and any run of them.
const BANNED_RE = BANNED_WORDS.map((w) => ({
  word: w,
  re: new RegExp(`(?<!${WORD})${w.split(/[\s-]+/).map(tokenRe).join('[\\s-]+')}(?!${WORD})`, 'iu'),
}))

/** The first banned word or phrase found in the text, or null. */
export function bannedHit(s: string): string | null {
  return BANNED_RE.find(({ re }) => re.test(s))?.word ?? null
}

// ---------- SQL ----------

/** $1 run (uuid), $2 the slugs asked about. One row with a `result` json column. */
export const CONTENT_PRECHECK_SQL = `select json_build_object(
  'open', exists (select 1 from bestie.catalogue_runs where id = $1::uuid and status = 'running'),
  'slugs', coalesce((select json_agg(slug) from bestie.catalogue_items where slug = any($2::text[])), '[]'::json)
) as result`
/** $1 the live source words, $2 the source ids (same length, same order). The pairs already stored. */
export const CONTENT_STORED_SQL = `select c.source, c.source_id
  from bestie.content_items c
  join unnest($1::text[], $2::text[]) as q(source, source_id) on q.source = c.source and q.source_id = c.source_id`
/**
 * $1 run (uuid), $2 the items as JSON text (`::text::jsonb`, not `::jsonb`: postgres.js would encode a string given
 * as jsonb a second time, into a JSON string). The run is locked `for share` so it cannot finish mid-write.
 * `inserted` has one flag per item, in order.
 */
export const CONTENT_ADD_SQL = `with run as (
  select id from bestie.catalogue_runs where id = $1::uuid and status = 'running' for share
), input as (
  select t.ord, t.i from jsonb_array_elements($2::text::jsonb) with ordinality as t(i, ord)
), ins as (
  insert into bestie.content_items (catalogue_item_id, source, source_id, title, url, duration_min, screen, screen_reason, run_id)
  select ci.id, i->>'source', i->>'sourceId', i->>'title', i->>'url', (i->>'durationMin')::int, i->>'screen', i->>'reason', run.id
  from input join run on true join bestie.catalogue_items ci on ci.slug = i->>'forSlug'
  on conflict (source, source_id) do nothing
  returning source, source_id
)
select json_build_object(
  'open', exists (select 1 from run),
  'inserted', coalesce((select json_agg(exists (select 1 from ins where ins.source = input.i->>'source' and ins.source_id = input.i->>'sourceId') order by input.ord) from input), '[]'::json)
) as result`

const rec0 = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? v : {}) as Record<string, unknown>

export function contentPrecheckFrom(row: unknown): { open: boolean; slugs: string[] } {
  const r = rec0(row)
  return { open: r.open === true, slugs: Array.isArray(r.slugs) ? r.slugs.map(String) : [] }
}

export const storedKey = (source: string, sourceId: string) => `${source}|${sourceId}`

export function storedFrom(rows: unknown): Set<string> {
  return new Set((Array.isArray(rows) ? rows : []).map((r) => storedKey(String(rec0(r).source), String(rec0(r).source_id))))
}

/** The write answer: one flag per item, or 'runNotOpen'. A count that does not match is an error, never a guess. */
export function contentWriteFrom(row: unknown, expected: number): boolean[] | 'runNotOpen' {
  const r = rec0(row)
  if (r.open === false) return 'runNotOpen'
  if (r.open === true && Array.isArray(r.inserted) && r.inserted.length === expected && r.inserted.every((x) => typeof x === 'boolean')) return r.inserted as boolean[]
  throw new Error('the content write gave no result')
}

// ---------- the sources ----------

/** Podcast Index's three headers: the key, the date in epoch seconds, and sha1(key + secret + date) in hex. */
export async function podcastIndexHeaders(key: string, secret: string, epochSeconds: number): Promise<Record<string, string>> {
  const date = String(epochSeconds)
  const digest = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(key + secret + date))
  const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
  return { 'X-Auth-Key': key, 'X-Auth-Date': date, Authorization: hex, 'User-Agent': 'Oriri' }
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
/** Plain one-line text: tags out, common entities decoded, white space collapsed, cut to `max`. */
function plain(v: unknown, max: number): string {
  if (typeof v !== 'string') return ''
  const s = v
    .replace(/<(?:br|\/p|\/div|\/li)[^>]*>/gi, ' ') // a break between blocks stays a gap
    .replace(/<[^>]*>/g, '')
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] === '#') {
        const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
        return Number.isInteger(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m
      }
      return ENTITIES[e.toLowerCase()] ?? m
    })
    .replace(/\s+/g, ' ')
    .trim()
  return s.length > max ? s.slice(0, max).trim() : s
}

const idOf = (v: unknown): string => (typeof v === 'number' && Number.isFinite(v) ? String(v) : typeof v === 'string' ? v.trim() : '')
const safeUrl = (v: unknown): string | null => {
  try {
    return typeof v === 'string' && v.length <= 500 && /^https:\/\/\S+$/i.test(v) && new URL(v).protocol === 'https:' ? v : null
  } catch {
    return null
  }
}

type Query = { q: string; slug: string }
type Found = { status: SourceStatus; candidates: Candidate[] }
/**
 * One lookup per query, run together; `one` gives that query's candidates, or null when a call failed. Any failure fails
 * the source (none of its candidates are used). Candidates are interleaved round-robin across the queries, so the
 * cap of 10 leaves every slug some, and a repeated id is kept once.
 */
async function searchAll<Q>(queries: Q[], one: (x: Q) => Promise<Candidate[] | null>): Promise<Found> {
  const lists = await Promise.all(queries.map((x) => one(x).catch(() => null)))
  if (lists.some((l) => l === null)) return { status: 'failed', candidates: [] }
  const rows = lists as Candidate[][]
  const seen = new Set<string>()
  const candidates: Candidate[] = []
  for (let n = 0; n < Math.max(0, ...rows.map((l) => l.length)); n++) {
    for (const l of rows) {
      const c = l[n]
      if (!c || seen.has(c.sourceId)) continue
      seen.add(c.sourceId)
      candidates.push(c)
    }
  }
  return { status: 'ok', candidates }
}

export const youtubeUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])

function recipes(deps: SweepContentDeps): Promise<Found> {
  const key = deps.keys.spoonacular
  if (!key) return Promise.resolve({ status: 'skipped', candidates: [] })
  return searchAll(RECIPE_QUERIES, async ({ q, slug }: Query) => {
    // sort=random so one week's top five are not every week's top five
    const data = await timedJson(
      `https://api.spoonacular.com/recipes/complexSearch?query=${encodeURIComponent(q)}&number=5&addRecipeInformation=true&maxReadyTime=20&sort=random`,
      { headers: { 'x-api-key': key } },
      deps.fetch,
    )
    if (!data) return null
    return list(data.results).flatMap((raw) => {
      const r = rec0(raw)
      const sourceId = idOf(r.id)
      const title = plain(r.title, MAX_TITLE)
      const url = safeUrl(r.sourceUrl) ?? safeUrl(r.spoonacularSourceUrl)
      if (!sourceId || !title || !url) return []
      const c: Candidate = { source: 'spoonacular', sourceId, title, url, summary: plain(r.summary, MAX_SUMMARY), forSlug: slug }
      if (typeof r.readyInMinutes === 'number' && Number.isInteger(r.readyInMinutes) && r.readyInMinutes >= 1 && r.readyInMinutes <= 1440) c.durationMin = r.readyInMinutes
      return [c]
    })
  })
}

/** For each named show: find its feed by title (only an exact normalised-title match counts), then take its latest episodes. */
async function podcasts(deps: SweepContentDeps): Promise<Found> {
  const { podcastKey, podcastSecret } = deps.keys
  if (!podcastKey || !podcastSecret) return { status: 'skipped', candidates: [] }
  const headers = await podcastIndexHeaders(podcastKey, podcastSecret, Math.floor(deps.now().getTime() / 1000))
  const base = 'https://api.podcastindex.org/api/1.0'
  return searchAll(SHOWS, async (show) => {
    const found = await timedJson(`${base}/search/bytitle?q=${encodeURIComponent(show.title)}`, { headers }, deps.fetch)
    if (!found) return null
    const want = normaliseName(show.title)
    const feed = list(found.feeds).map(rec0).find((f) => idOf(f.id) !== '' && normaliseName(plain(f.title, MAX_TITLE)) === want)
    if (!feed) return []
    const eps = await timedJson(`${base}/episodes/byfeedid?id=${encodeURIComponent(idOf(feed.id))}&max=5`, { headers }, deps.fetch)
    if (!eps) return null
    return list(eps.items).flatMap((raw) => {
      const e = rec0(raw)
      const sourceId = idOf(e.id)
      const title = plain(e.title, MAX_TITLE)
      const url = safeUrl(e.link)
      if (!sourceId || !title || !url) return []
      const c: Candidate = { source: 'podcastindex', sourceId, title, url, summary: plain(e.description, MAX_SUMMARY), forSlug: show.slug }
      const min = typeof e.duration === 'number' ? Math.round(e.duration / 60) : 0
      if (min >= 1 && min <= 1440) c.durationMin = min
      return [c]
    })
  })
}

function videos(deps: SweepContentDeps): Promise<Found> {
  const key = deps.keys.youtube
  if (!key) return Promise.resolve({ status: 'skipped', candidates: [] })
  return searchAll(VIDEO_QUERIES, async ({ q, slug }: Query) => {
    // medium is 4 to 20 minutes: short (under 4) cannot fill a 10 to 30 minute stretch or pilates slot
    const data = await timedJson(
      `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoDuration=medium&maxResults=5&q=${encodeURIComponent(q)}`,
      { headers: { 'X-Goog-Api-Key': key } },
      deps.fetch,
    )
    if (!data) return null
    return list(data.items).flatMap((raw) => {
      const v = rec0(raw)
      const sourceId = idOf(rec0(v.id).videoId)
      const snippet = rec0(v.snippet)
      const title = plain(snippet.title, MAX_TITLE)
      if (!/^[\w-]{1,64}$/.test(sourceId) || !title) return []
      return [{ source: 'youtube' as const, sourceId, title, url: youtubeUrl(sourceId), summary: plain(snippet.description, MAX_SUMMARY), forSlug: slug }]
    })
  })
}

// ---------- tickets ----------

const enc = new TextEncoder()
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('')
const hmacKey = (raw: BufferSource) => crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])

/** The ticket key: HMAC-SHA256(SWEEP_TOKEN, 'sweep-content-ticket-v1'), so the token itself never signs a ticket. */
export async function ticketKey(sweepToken: string): Promise<CryptoKey> {
  const derived = await crypto.subtle.sign('HMAC', await hmacKey(enc.encode(sweepToken)), enc.encode('sweep-content-ticket-v1'))
  return hmacKey(derived)
}

export type TicketFields = Pick<Candidate, 'source' | 'sourceId' | 'url' | 'title' | 'summary' | 'forSlug'> & { runId: string }

/** The canonical encoding: a JSON array in a fixed order, so no field can run into the next. */
export const ticketMessage = (f: TicketFields): string =>
  JSON.stringify(['v1', f.source, f.sourceId, f.url, f.title, f.summary, f.forSlug, f.runId.toLowerCase()])

/** HMAC-SHA256 of the canonical encoding, in hex. */
export async function contentTicket(key: CryptoKey, f: TicketFields): Promise<string> {
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(ticketMessage(f))))
}

/** True when the ticket is the one the door gave for exactly these fields in this run. Compared in constant time. */
export async function ticketMatches(key: CryptoKey, f: TicketFields, ticket: string): Promise<boolean> {
  return tokensMatch(ticket, await contentTicket(key, f))
}

// ---------- validation ----------

/** The summary as the candidate gave it: text of at most 500 characters, '' when it had none. */
function summaryOf(v: unknown): string {
  if (!given(v)) return ''
  if (typeof v !== 'string') return bad('summary must be text')
  const s = v.trim()
  if (s.length > MAX_SUMMARY) bad(`summary must be ${MAX_SUMMARY} characters or fewer`)
  return s
}

/** The items, or the first problem in plain words. The tickets are checked in postContent. */
export function parseContent(body: unknown): { runId: string; items: ContentItem[] } | string {
  try {
    const b = rec(body)
    const id = runId(b.runId)
    if (!Array.isArray(b.items) || b.items.length === 0) bad('items needs at least one item')
    if ((b.items as unknown[]).length > MAX_ITEMS) bad(`Send at most ${MAX_ITEMS} items`)
    const seen = new Set<string>()
    const items = (b.items as unknown[]).map((raw, n): ContentItem => {
      const at = `Item ${n + 1}: `
      try {
        const a = rec(raw)
        if (typeof a.source !== 'string' || !SOURCES.includes(a.source as ContentSource)) bad('source must be spoonacular, podcastindex or youtube')
        const source = a.source as ContentSource
        const sourceId = text(a.sourceId, 'sourceId', 200)
        if (seen.has(storedKey(source, sourceId))) bad(`${source} ${sourceId} is listed twice`)
        seen.add(storedKey(source, sourceId))
        const out: ContentItem = {
          source, sourceId,
          title: text(a.title, 'title', MAX_TITLE),
          url: https(a.url, 'url'),
          forSlug: text(a.forSlug, 'forSlug', 100),
          summary: summaryOf(a.summary),
          ticket: typeof a.ticket === 'string' && /^[0-9a-f]{64}$/.test(a.ticket) ? a.ticket : bad('ticket is needed: send the ticket the candidate came with'),
          verdict: a.verdict === 'pass' || a.verdict === 'hold' ? a.verdict : bad("verdict must be 'pass' or 'hold'"),
        }
        if (source === 'youtube' && out.url !== youtubeUrl(sourceId)) bad(`url must be ${youtubeUrl(sourceId)}`)
        if (!SOURCE_SLUGS[source].includes(out.forSlug)) bad(`forSlug ${out.forSlug} is not one a ${source} item can fill`)
        if (given(a.durationMin)) out.durationMin = minutes(a.durationMin, 'durationMin')
        if (given(a.reason) && a.reason !== '') out.reason = text(a.reason, 'reason', MAX_REASON)
        return out
      } catch (e) {
        if (e instanceof Bad) throw new Bad(at + e.message)
        throw e
      }
    })
    return { runId: id, items }
  } catch (e) {
    if (e instanceof Bad) return e.message
    throw e
  }
}

/** What an item is stored as: held when the task held it or a banned word is in its title or summary. */
export function toStored(i: ContentItem): StoredItem {
  const out: StoredItem = { source: DB_SOURCE[i.source], sourceId: i.sourceId, title: i.title, url: i.url, forSlug: i.forSlug, screen: 'passed' }
  if (i.durationMin !== undefined) out.durationMin = i.durationMin
  if (bannedHit(i.title) || bannedHit(i.summary)) {
    out.screen = 'held'
    out.reason = 'Held by the word check'
  } else if (i.verdict === 'hold') {
    out.screen = 'held'
    out.reason = i.reason ?? 'Held by the task'
  }
  return out
}

// ---------- handlers (the caller has already passed sweepAuth) ----------

const refused = (r: ContentRefusal, problem?: string) => ({ result: problem ? { refused: r, problem } : { refused: r } })

/** `sweepToken` is SWEEP_TOKEN (the route has already passed sweepAuth with it): the ticket key comes from it. */
export async function getCandidates(c: Context, deps: SweepContentDeps, sweepToken: string): Promise<Response> {
  const id = c.req.query('runId')
  if (!id || !isUuid(id)) return c.json(refused('invalid', 'runId must be the id of an open run'))
  try {
    if (!(await deps.precheck(id, [])).open) return c.json(refused('runNotOpen'))
    const [r, p, v] = await Promise.all([recipes(deps), podcasts(deps), videos(deps)])
    const all = [...r.candidates, ...p.candidates, ...v.candidates]
    const stored = all.length > 0
      ? await deps.stored(all.map((x) => ({ source: DB_SOURCE[x.source], sourceId: x.sourceId })))
      : new Set<string>()
    const fresh = all.filter((x) => !stored.has(storedKey(DB_SOURCE[x.source], x.sourceId)))
    const count: Record<string, number> = {}
    const kept = fresh.filter((x) => (count[x.source] = (count[x.source] ?? 0) + 1) <= MAX_PER_SOURCE)
    const key = await ticketKey(sweepToken)
    const candidates: TicketedCandidate[] = await Promise.all(kept.map(async (x) => ({ ...x, ticket: await contentTicket(key, { ...x, runId: id }) })))
    return c.json({ candidates, sources: { spoonacular: r.status, podcastindex: p.status, youtube: v.status } })
  } catch (err) {
    console.error('admin/sweep/content/candidates: failed', (err as { message?: string } | null)?.message)
    return c.json({ error: 'Could not fetch the candidates' }, 500)
  }
}

export async function postContent(c: Context, deps: SweepContentDeps, sweepToken: string): Promise<Response> {
  const body = parseContent(await c.req.json().catch(() => null))
  if (typeof body === 'string') return c.json(refused('invalid', body))
  try {
    // Before anything else: every item must be a candidate the door gave this run, sent back unchanged.
    const key = await ticketKey(sweepToken)
    for (const [n, i] of body.items.entries()) {
      if (!(await ticketMatches(key, { ...i, runId: body.runId }, i.ticket))) {
        return c.json(refused('invalid', `Item ${n + 1}: its ticket does not match. Send a candidate from this run's list unchanged, with its ticket`))
      }
    }
    const slugs = [...new Set(body.items.map((i) => i.forSlug))]
    const pre = await deps.precheck(body.runId, slugs)
    if (!pre.open) return c.json(refused('runNotOpen'))
    const missing = slugs.find((s) => !pre.slugs.includes(s))
    if (missing) return c.json(refused('invalid', `forSlug ${missing} is not in the catalogue`))
    const stored = body.items.map(toStored)
    const inserted = await deps.add({ runId: body.runId, items: stored })
    if (inserted === 'runNotOpen') return c.json(refused('runNotOpen'))
    const items: ItemResult[] = stored.map((s, n) => (!inserted[n] ? 'known' : s.screen === 'held' ? 'held' : 'added'))
    return c.json({ result: { items } })
  } catch (err) {
    console.error('admin/sweep/content: failed', (err as { message?: string } | null)?.message)
    return c.json({ error: 'Could not store the content' }, 500)
  }
}
