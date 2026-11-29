import { createHash, createHmac } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import { createAdminApp, type AdminDeps } from './app'
import {
  BANNED_WORDS, CONTENT_ADD_SQL, CONTENT_PRECHECK_SQL, CONTENT_STORED_SQL, bannedHit, contentPrecheckFrom, contentWriteFrom,
  contentTicket, podcastIndexHeaders, storedFrom, ticketKey, ticketMessage, type ContentWrite, type SweepContentDeps,
} from './sweepContent'

const RUN = '11111111-1111-4111-8111-111111111111'
const OTHER_RUN = '22222222-2222-4222-8222-222222222222'
const TOKEN = 'tok'
const TICKET = expect.stringMatching(/^[0-9a-f]{64}$/)
const NOW = new Date('2026-11-29T10:00:00Z')
const SLUGS = ['fridge', 'oats', 'glowbowl', 'smoothiehome', 'podcast', 'teafortwo', 'stretch', 'matpilates']

const json = (body: unknown, ok = true) => ({ ok, status: ok ? 200 : 500, json: async () => body }) as unknown as Response

const recipe = (id: number, over: Record<string, unknown> = {}) => ({
  id, title: `Recipe ${id}`, sourceUrl: `https://recipes.example.test/${id}`, readyInMinutes: 15, summary: '<b>Quick</b> and <a href="x">tasty</a>.', ...over,
})
const episode = (id: number, over: Record<string, unknown> = {}) => ({ id, title: `Episode ${id}`, link: `https://show.example.test/ep/${id}`, description: 'An episode', duration: 1500, ...over })
const video = (id: string, over: Record<string, unknown> = {}) => ({ id: { videoId: id }, snippet: { title: `Video ${id}`, description: 'A video' }, ...over })

/** A fetch that answers by host. `over` replaces one host's answer. */
function mkFetch(over: Record<string, () => Promise<Response> | Response> = {}) {
  return vi.fn(async (url: string | URL | Request) => {
    const u = String(url)
    for (const [host, fn] of Object.entries(over)) if (u.includes(host)) return fn()
    if (u.includes('spoonacular')) return json({ results: [recipe(1), recipe(2)] })
    if (u.includes('search/bytitle')) {
      const q = decodeURIComponent(u.split('q=')[1])
      return json({ feeds: [{ id: 9, title: 'Some Other Show' }, { id: q.startsWith('The Mel') ? 100 : 200, title: q }] })
    }
    if (u.includes('episodes/byfeedid')) {
      const feedId = Number(new URL(u).searchParams.get('id'))
      return json({ items: [episode(feedId * 10 + 1), episode(feedId * 10 + 2)] })
    }
    if (u.includes('googleapis.com/youtube')) return json({ items: [video('v1'), video('v2')] })
    throw new Error(`unexpected ${u}`)
  })
}

function mkDeps(over: Partial<SweepContentDeps> = {}, fetchOver: Record<string, () => Promise<Response> | Response> = {}) {
  const fetch = mkFetch(fetchOver)
  const deps = {
    precheck: vi.fn(async () => ({ open: true, slugs: SLUGS })),
    stored: vi.fn(async () => new Set<string>()),
    add: vi.fn(async (w: ContentWrite) => w.items.map(() => true)),
    keys: { spoonacular: 'SPOON', podcastKey: 'PKEY', podcastSecret: 'PSECRET', youtube: 'YT' },
    fetch: fetch as unknown as typeof globalThis.fetch,
    now: () => NOW,
    ...over,
  } as SweepContentDeps
  return { deps, fetch }
}

const app = (deps: SweepContentDeps) => createAdminApp({ sweep: { token: 'tok', runs: {}, content: deps } } as unknown as AdminDeps)
const get = (deps: SweepContentDeps, runId: string | null = RUN, token = 'tok') =>
  app(deps).request(`/admin/sweep/content/candidates${runId === null ? '' : `?runId=${runId}`}`, { headers: { Authorization: `Bearer ${token}` } })
/** The door's ticket for an item's fields, as a candidate of `runId`, signed with `token`. */
async function ticketFor(i: Record<string, unknown>, runId = RUN, token = TOKEN): Promise<string> {
  const f = { source: i.source, sourceId: i.sourceId, url: i.url, title: i.title, summary: i.summary ?? '', forSlug: i.forSlug, runId }
  return contentTicket(await ticketKey(token), f as Parameters<typeof contentTicket>[1])
}
/** Gives each item that has no `ticket` key (and string fields) the ticket the door would have given it. */
async function signed(b: unknown): Promise<unknown> {
  if (!b || typeof b !== 'object' || !Array.isArray((b as { items?: unknown }).items)) return b
  const x = b as { runId?: unknown; items: unknown[] }
  const items = await Promise.all(x.items.map(async (i) => {
    if (!i || typeof i !== 'object' || 'ticket' in i) return i
    const r = i as Record<string, unknown>
    const ok = ['source', 'sourceId', 'url', 'title', 'forSlug'].every((k) => typeof r[k] === 'string') && (r.summary === undefined || typeof r.summary === 'string')
    return ok && typeof x.runId === 'string' ? { ...r, ticket: await ticketFor(r, x.runId) } : r
  }))
  return { ...x, items }
}
const post = async (deps: SweepContentDeps, body: unknown, token = 'tok') =>
  app(deps).request('/admin/sweep/content', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(await signed(body)),
  })
const result = async (res: Response) => (await res.json() as { result: Record<string, unknown> }).result

const item = (over: Record<string, unknown> = {}) => ({
  source: 'spoonacular', sourceId: '1', title: 'Quick veggie omelette', url: 'https://recipes.example.test/1', durationMin: 10, forSlug: 'fridge', verdict: 'pass', ...over,
})
const body = (items: unknown[], over: Record<string, unknown> = {}) => ({ runId: RUN, items, ...over })

describe('GET /admin/sweep/content/candidates', () => {
  it('needs the sweep token and spends nothing without it', async () => {
    const { deps, fetch } = mkDeps()
    expect((await get(deps, RUN, 'wrong')).status).toBe(401)
    expect(deps.precheck).not.toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('returns candidates from the three sources with their statuses', async () => {
    const { deps } = mkDeps()
    const res = await get(deps)
    expect(res.status).toBe(200)
    const out = await res.json() as { candidates: Record<string, unknown>[]; sources: Record<string, string> }
    expect(out.sources).toEqual({ spoonacular: 'ok', podcastindex: 'ok', youtube: 'ok' })
    const bySource = (s: string) => out.candidates.filter((c) => c.source === s)
    expect(bySource('spoonacular').length).toBeGreaterThan(0)
    expect(bySource('podcastindex').length).toBeGreaterThan(0)
    expect(bySource('youtube').length).toBeGreaterThan(0)
    expect(bySource('spoonacular')[0]).toEqual({
      source: 'spoonacular', sourceId: '1', title: 'Recipe 1', url: 'https://recipes.example.test/1', durationMin: 15, summary: 'Quick and tasty.', forSlug: 'fridge', ticket: TICKET,
    })
    expect(bySource('podcastindex')[0]).toEqual({ source: 'podcastindex', sourceId: '1001', title: 'Episode 1001', url: 'https://show.example.test/ep/1001', durationMin: 25, summary: 'An episode', forSlug: 'podcast', ticket: TICKET })
    expect(bySource('youtube')[0]).toMatchObject({ sourceId: 'v1', url: 'https://www.youtube.com/watch?v=v1', summary: 'A video' })
    expect(bySource('youtube')[0]).not.toHaveProperty('durationMin')
  })

  it('asks Spoonacular for the four recipe titles with the key in a header, never in the URL', async () => {
    const { deps, fetch } = mkDeps()
    await get(deps)
    const calls = fetch.mock.calls.filter(([u]) => String(u).includes('spoonacular'))
    expect(calls).toHaveLength(4)
    const urls = calls.map(([u]) => String(u))
    expect(urls.every((u) => u.startsWith('https://api.spoonacular.com/recipes/complexSearch?'))).toBe(true)
    expect(urls.every((u) => u.includes('number=5') && u.includes('addRecipeInformation=true') && u.includes('maxReadyTime=20') && u.includes('sort=random'))).toBe(true)
    expect(urls.some((u) => u.includes('query=' + encodeURIComponent('Protein overnight oats')))).toBe(true)
    expect(urls.join('')).not.toContain('SPOON')
    expect((calls[0][1] as RequestInit).headers).toMatchObject({ 'x-api-key': 'SPOON' })
  })

  it('asks YouTube for short videos with the key in a header', async () => {
    const { deps, fetch } = mkDeps()
    await get(deps)
    const calls = fetch.mock.calls.filter(([u]) => String(u).includes('googleapis.com/youtube'))
    expect(calls.length).toBeGreaterThan(0)
    const u = String(calls[0][0])
    expect(u).toContain('part=snippet')
    expect(u).toContain('type=video')
    expect(u).toContain('videoDuration=medium')
    expect(u).toContain('maxResults=5')
    expect(u).not.toContain('YT')
    expect((calls[0][1] as RequestInit).headers).toMatchObject({ 'X-Goog-Api-Key': 'YT' })
  })

  it('a fresh week gives every recipe slug at least 2 before the cap of 10', async () => {
    let call = 0
    const { deps } = mkDeps({}, { spoonacular: () => { const base = ++call * 100; return json({ results: [1, 2, 3, 4, 5].map((i) => recipe(base + i)) }) } })
    const out = await (await get(deps)).json() as { candidates: { source: string; forSlug: string }[] }
    const mine = out.candidates.filter((c) => c.source === 'spoonacular')
    expect(mine).toHaveLength(10)
    for (const slug of ['fridge', 'oats', 'glowbowl', 'smoothiehome']) expect(mine.filter((c) => c.forSlug === slug).length).toBeGreaterThanOrEqual(2)
  })

  it('finds each named show by exact title, then takes its episodes', async () => {
    const { deps, fetch } = mkDeps()
    const out = await (await get(deps)).json() as { candidates: { source: string; sourceId: string; forSlug: string }[] }
    const urls = fetch.mock.calls.map(([u]) => String(u)).filter((u) => u.includes('podcastindex'))
    expect(urls).toContain('https://api.podcastindex.org/api/1.0/search/bytitle?q=' + encodeURIComponent('The Mel Robbins Podcast'))
    expect(urls).toContain('https://api.podcastindex.org/api/1.0/search/bytitle?q=' + encodeURIComponent('Tea for Two'))
    expect(urls).toContain('https://api.podcastindex.org/api/1.0/episodes/byfeedid?id=100&max=5')
    expect(urls).toContain('https://api.podcastindex.org/api/1.0/episodes/byfeedid?id=200&max=5')
    const pod = out.candidates.filter((c) => c.source === 'podcastindex')
    expect(pod.filter((c) => c.forSlug === 'podcast').map((c) => c.sourceId)).toEqual(['1001', '1002'])
    expect(pod.filter((c) => c.forSlug === 'teafortwo').map((c) => c.sourceId)).toEqual(['2001', '2002'])
  })

  it('a show with no exactly-titled feed gives no candidates and the source is still ok', async () => {
    const { deps, fetch } = mkDeps({}, { 'search/bytitle': () => json({ feeds: [{ id: 5, title: 'The Mel Robbins Podcast Fan Edits' }, { id: 6, title: 'Tea for Two Cups' }] }) })
    const out = await (await get(deps)).json() as { candidates: { source: string }[]; sources: Record<string, string> }
    expect(out.sources.podcastindex).toBe('ok')
    expect(out.candidates.some((c) => c.source === 'podcastindex')).toBe(false)
    expect(fetch.mock.calls.some(([u]) => String(u).includes('byfeedid'))).toBe(false)
  })

  it('matches a show title ignoring case and punctuation, and fails the source when the episodes call fails', async () => {
    const loose = mkDeps({}, { 'search/bytitle': () => json({ feeds: [{ id: 7, title: 'the MEL Robbins podcast!' }] }) })
    const ok = await (await get(loose.deps)).json() as { candidates: { sourceId: string; forSlug: string }[] }
    expect(ok.candidates.some((c) => c.forSlug === 'podcast')).toBe(true)
    const failing = mkDeps({}, { 'episodes/byfeedid': () => json({}, false) })
    const out = await (await get(failing.deps)).json() as { candidates: { source: string }[]; sources: Record<string, string> }
    expect(out.sources.podcastindex).toBe('failed')
    expect(out.candidates.some((c) => c.source === 'podcastindex')).toBe(false)
  })

  it('leaves durationMin off an episode with no duration', async () => {
    const { deps } = mkDeps({}, { 'episodes/byfeedid': () => json({ items: [{ id: 5, title: 'E', link: 'https://show.example.test/e' }] }) })
    const out = await (await get(deps)).json() as { candidates: { source: string }[] }
    expect(out.candidates.find((c) => c.source === 'podcastindex')).not.toHaveProperty('durationMin')
  })

  it('a missing SPOONACULAR_API_KEY skips recipes and still fetches the others', async () => {
    const { deps, fetch } = mkDeps({ keys: { spoonacular: null, podcastKey: 'PKEY', podcastSecret: 'PSECRET', youtube: 'YT' } })
    const out = await (await get(deps)).json() as { candidates: { source: string }[]; sources: Record<string, string> }
    expect(out.sources).toEqual({ spoonacular: 'skipped', podcastindex: 'ok', youtube: 'ok' })
    expect(out.candidates.some((c) => c.source === 'spoonacular')).toBe(false)
    expect(out.candidates.some((c) => c.source === 'podcastindex')).toBe(true)
    expect(out.candidates.some((c) => c.source === 'youtube')).toBe(true)
    expect(fetch.mock.calls.some(([u]) => String(u).includes('spoonacular'))).toBe(false)
  })

  it('a missing Podcast Index secret or YouTube key skips that source', async () => {
    const { deps } = mkDeps({ keys: { spoonacular: 'SPOON', podcastKey: 'PKEY', podcastSecret: null, youtube: null } })
    const out = await (await get(deps)).json() as { sources: Record<string, string> }
    expect(out.sources).toEqual({ spoonacular: 'ok', podcastindex: 'skipped', youtube: 'skipped' })
  })

  it('a source that errors, answers non-2xx or times out is failed and the others still return', async () => {
    const { deps } = mkDeps({}, { spoonacular: () => json({}, false), podcastindex: () => { throw new Error('boom') } })
    const out = await (await get(deps)).json() as { candidates: { source: string }[]; sources: Record<string, string> }
    expect(out.sources).toEqual({ spoonacular: 'failed', podcastindex: 'failed', youtube: 'ok' })
    expect(out.candidates.every((c) => c.source === 'youtube')).toBe(true)
    expect(out.candidates.length).toBeGreaterThan(0)
  })

  it('a source that hangs past 6 seconds is failed, with the body read covered too', async () => {
    vi.useFakeTimers()
    try {
      const { deps } = mkDeps({}, {
        spoonacular: () => new Promise<Response>(() => {}),
        youtube: () => ({ ok: true, status: 200, json: () => new Promise(() => {}) }) as unknown as Response,
      })
      const pending = get(deps)
      await vi.advanceTimersByTimeAsync(6100)
      const out = await (await pending).json() as { sources: Record<string, string> }
      expect(out.sources).toEqual({ spoonacular: 'failed', podcastindex: 'ok', youtube: 'failed' })
    } finally {
      vi.useRealTimers()
    }
  })

  it('does not return a (source, sourceId) that is already stored', async () => {
    const { deps } = mkDeps({ stored: vi.fn(async () => new Set(['recipe_api|1', 'youtube|v2'])) })
    const out = await (await get(deps)).json() as { candidates: { source: string; sourceId: string }[] }
    const ids = out.candidates.map((c) => `${c.source}:${c.sourceId}`)
    expect(ids).not.toContain('spoonacular:1')
    expect(ids).toContain('spoonacular:2')
    expect(ids).not.toContain('youtube:v2')
    expect(ids).toContain('youtube:v1')
    expect(ids).toContain('podcastindex:1001')
  })

  it('returns at most 10 per source', async () => {
    let n = 0
    const { deps } = mkDeps({}, { spoonacular: () => json({ results: Array.from({ length: 5 }, () => recipe(1000 + n++)) }) })
    const out = await (await get(deps)).json() as { candidates: { source: string }[] }
    expect(out.candidates.filter((c) => c.source === 'spoonacular').length).toBe(10)
  })

  it('drops a candidate with no https link or no title, and a repeat of the same id', async () => {
    const { deps } = mkDeps({}, {
      spoonacular: () => json({ results: [recipe(1, { sourceUrl: 'http://plain.example.test' }), recipe(2, { title: '' }), recipe(3), recipe(3)] }),
    })
    const out = await (await get(deps)).json() as { candidates: { source: string; sourceId: string; forSlug: string }[] }
    const rec = out.candidates.filter((c) => c.source === 'spoonacular' && c.forSlug === 'fridge')
    expect(rec.map((c) => c.sourceId)).toEqual(['3'])
  })

  it('keeps title and summary within the limits the POST accepts', async () => {
    const { deps } = mkDeps({}, { spoonacular: () => json({ results: [recipe(1, { title: 'T'.repeat(300), summary: 'S'.repeat(900) })] }) })
    const out = await (await get(deps)).json() as { candidates: { source: string; title: string; summary: string }[] }
    const c = out.candidates.find((x) => x.source === 'spoonacular')!
    expect(c.title.length).toBeLessThanOrEqual(200)
    expect(c.summary.length).toBeLessThanOrEqual(500)
  })

  it('answers runNotOpen for a closed run without calling any source', async () => {
    const { deps, fetch } = mkDeps({ precheck: vi.fn(async () => ({ open: false, slugs: [] })) })
    expect(await result(await get(deps))).toEqual({ refused: 'runNotOpen' })
    expect(fetch).not.toHaveBeenCalled()
  })

  it('answers invalid for a missing or bad runId without calling anything', async () => {
    const { deps, fetch } = mkDeps()
    expect((await result(await get(deps, null))).refused).toBe('invalid')
    expect((await result(await get(deps, 'nope'))).refused).toBe('invalid')
    expect(deps.precheck).not.toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('never puts a key in a response or an error', async () => {
    const { deps } = mkDeps({}, { spoonacular: () => { throw new Error('SPOON PSECRET YT') } })
    const text = await (await get(deps)).text()
    for (const k of ['SPOON', 'PKEY', 'PSECRET', 'YT"']) expect(text).not.toContain(k)
  })
})

describe('content tickets', () => {
  type Cand = Record<string, unknown> & { ticket: string }
  const candidates = async (deps: SweepContentDeps, runId = RUN) => ((await (await get(deps, runId)).json()) as { candidates: Cand[] }).candidates
  const asItem = (c: Cand, over: Record<string, unknown> = {}) => ({ ...c, verdict: 'pass', ...over })

  it('every candidate carries HMAC-SHA256(HMAC-SHA256(SWEEP_TOKEN, sweep-content-ticket-v1), canonical fields) in hex', async () => {
    const { deps } = mkDeps()
    const cs = await candidates(deps)
    expect(cs.length).toBeGreaterThan(0)
    const derived = createHmac('sha256', TOKEN).update('sweep-content-ticket-v1').digest()
    for (const c of cs) {
      const msg = JSON.stringify(['v1', c.source, c.sourceId, c.url, c.title, c.summary, c.forSlug, RUN])
      expect(c.ticket).toBe(createHmac('sha256', derived).update(msg).digest('hex'))
    }
    expect(ticketMessage({ source: 'youtube', sourceId: 'a', url: 'u', title: 't', summary: '', forSlug: 's', runId: RUN.toUpperCase() }))
      .toBe(JSON.stringify(['v1', 'youtube', 'a', 'u', 't', '', 's', RUN]))
  })

  it('candidates sent back unchanged with their tickets are stored', async () => {
    const { deps } = mkDeps()
    const cs = await candidates(deps)
    const out = await result(await post(deps, body(cs.map((c) => asItem(c)))))
    expect(out.items).toEqual(cs.map(() => 'added'))
    expect(deps.add).toHaveBeenCalledTimes(1)
  })

  it('the banned-word check runs on the ticketed summary: a candidate whose summary has one is held, and leaving the summary out is refused', async () => {
    const { deps } = mkDeps({}, { spoonacular: () => json({ results: [recipe(7, { summary: 'A detox bowl' })] }) })
    const [c] = (await candidates(deps)).filter((x) => x.source === 'spoonacular')
    expect(c.summary).toBe('A detox bowl')
    const { summary: _s, ...noSummary } = c
    expect(await result(await post(deps, body([asItem(noSummary as Cand)])))).toMatchObject({ refused: 'invalid' })
    expect(deps.add).not.toHaveBeenCalled()
    expect(await result(await post(deps, body([asItem(c)])))).toEqual({ items: ['held'] })
  })

  const tampered: [string, (c: Cand) => Record<string, unknown>][] = [
    ['a tampered title', (c) => asItem(c, { title: `${c.title} (best ever)` })],
    ['a tampered url', (c) => asItem(c, { url: 'https://evil.example.test/1' })],
    ['a tampered summary', (c) => asItem(c, { summary: 'Something else' })],
    ['a tampered forSlug', (c) => asItem(c, { forSlug: 'oats' })],
    ['a tampered sourceId', (c) => asItem(c, { sourceId: '999' })],
    ['a missing ticket', (c) => asItem(c, { ticket: undefined })], // the key stays, so the test helper doesn't sign it; JSON drops it
    ['an empty ticket', (c) => asItem(c, { ticket: '' })],
    ['a ticket in capitals', (c) => asItem(c, { ticket: c.ticket.toUpperCase() })],
    ['a ticket one character off', (c) => asItem(c, { ticket: (c.ticket[0] === 'a' ? 'b' : 'a') + c.ticket.slice(1) })],
  ]
  it.each(tampered)('refuses %s as invalid and stores nothing', async (_n, change) => {
    const { deps } = mkDeps()
    const [c] = (await candidates(deps)).filter((x) => x.source === 'spoonacular' && x.forSlug === 'fridge')
    const out = await result(await post(deps, body([change(c)])))
    expect(out.refused).toBe('invalid')
    expect(String(out.problem)).toMatch(/^Item 1: /)
    expect(deps.add).not.toHaveBeenCalled()
    expect(deps.precheck).toHaveBeenCalledTimes(1) // the GET's only: the POST stops before the run check
  })

  it('refuses a ticket from another run', async () => {
    const { deps } = mkDeps()
    const [c] = await candidates(deps, OTHER_RUN)
    const out = await result(await post(deps, body([asItem(c)])))
    expect(out).toMatchObject({ refused: 'invalid' })
    expect(deps.add).not.toHaveBeenCalled()
    expect(await result(await post(deps, body([asItem(c)], { runId: OTHER_RUN })))).toMatchObject({ items: ['added'] })
  })

  it('refuses a ticket made with another token', async () => {
    const { deps } = mkDeps()
    const i = item()
    const out = await result(await post(deps, body([{ ...i, ticket: await ticketFor(i, RUN, 'another-token') }])))
    expect(out).toMatchObject({ refused: 'invalid' })
    expect(deps.add).not.toHaveBeenCalled()
  })

  it('one bad ticket among good ones refuses the whole POST', async () => {
    const { deps } = mkDeps()
    const cs = await candidates(deps)
    const items = cs.map((c, n) => (n === cs.length - 1 ? asItem(c, { title: 'Changed' }) : asItem(c)))
    const out = await result(await post(deps, body(items)))
    expect(out.refused).toBe('invalid')
    expect(String(out.problem)).toContain(`Item ${cs.length}: `)
    expect(deps.add).not.toHaveBeenCalled()
  })
})

describe('podcastIndexHeaders', () => {
  it('signs sha1(key + secret + date) for a fixed date', async () => {
    const h = await podcastIndexHeaders('KEY', 'SECRET', 1700000000)
    expect(h['X-Auth-Key']).toBe('KEY')
    expect(h['X-Auth-Date']).toBe('1700000000')
    expect(h.Authorization).toBe(createHash('sha1').update('KEYSECRET1700000000').digest('hex'))
  })

  it('is what the search request sends', async () => {
    const { deps, fetch } = mkDeps()
    await get(deps)
    const calls = fetch.mock.calls.filter(([u]) => String(u).includes('podcastindex'))
    expect(calls.length).toBe(4) // bytitle + byfeedid for each of the two shows
    const epoch = Math.floor(NOW.getTime() / 1000)
    for (const call of calls) {
      expect((call[1] as RequestInit).headers).toMatchObject({
        'X-Auth-Key': 'PKEY',
        'X-Auth-Date': String(epoch),
        Authorization: createHash('sha1').update(`PKEYPSECRET${epoch}`).digest('hex'),
      })
    }
  })
})

describe('bannedHit', () => {
  it('lists the banned words exactly', () => {
    expect(BANNED_WORDS).toEqual(['diet', 'weight loss', 'lose weight', 'calories', 'fat burn', 'detox', 'cleanse', 'guilt-free', 'clean eating', 'supplement', 'cure', 'skinny', 'slim', 'keto', 'fasting'])
  })

  it('matches whole words and phrases, case-insensitively', () => {
    expect(bannedHit('7-day DETOX smoothie')).toBe('detox')
    expect(bannedHit('Slim fit tips')).toBe('slim')
    expect(bannedHit('How to Lose  Weight fast')).toBe('lose weight')
    expect(bannedHit('A guilt-free treat')).toBe('guilt-free')
    expect(bannedHit('Clean Eating for beginners')).toBe('clean eating')
    expect(bannedHit('Intermittent fasting')).toBe('fasting')
    expect(bannedHit('Keto.')).toBe('keto')
    expect(bannedHit('(cure)')).toBe('cure')
  })

  it('matches the everyday forms of each word', () => {
    for (const t of ['Dieting and diets', 'Low-calorie snack', '500-calorie lunch', 'Supplements guide', 'Detoxing tea', 'Slimming soup', 'fat-burning HIIT', 'A fat burner', 'losing weight', 'Cleansing bowl', 'Cured salmon', 'Slimmer you', 'Intermittent fastings']) {
      expect(bannedHit(t), t).not.toBeNull()
    }
  })

  it('does not match inside a longer word', () => {
    expect(bannedHit('A slimline kettle')).toBeNull()
    expect(bannedHit('Breakfasting in bed')).toBeNull()
    expect(bannedHit('Secure your time')).toBeNull()
    expect(bannedHit('A dietary guide')).toBeNull()
    expect(bannedHit('Ketogenic')).toBeNull()
    expect(bannedHit('A gentle stretch')).toBeNull()
    expect(bannedHit('A bare cur or los')).toBeNull()
  })
})

describe('POST /admin/sweep/content', () => {
  it('needs the sweep token', async () => {
    const { deps } = mkDeps()
    expect((await post(deps, body([item()]), 'wrong')).status).toBe(401)
    expect(deps.precheck).not.toHaveBeenCalled()
    expect(deps.add).not.toHaveBeenCalled()
  })

  it("a verdict 'pass' on the title '7-day detox smoothie' is stored held, by the word check", async () => {
    const { deps } = mkDeps()
    const res = await post(deps, body([item({ title: '7-day detox smoothie', verdict: 'pass', forSlug: 'smoothiehome' })]))
    expect(await result(res)).toEqual({ items: ['held'] })
    const w = (deps.add as ReturnType<typeof vi.fn>).mock.calls[0][0] as ContentWrite
    expect(w.items[0]).toMatchObject({ screen: 'held', reason: 'Held by the word check', source: 'recipe_api' })
  })

  it('holds on a banned word in the summary too, even with a pass', async () => {
    const { deps } = mkDeps()
    const res = await post(deps, body([item({ summary: 'A fat burn plan' })]))
    expect(await result(res)).toEqual({ items: ['held'] })
    const w = (deps.add as ReturnType<typeof vi.fn>).mock.calls[0][0] as ContentWrite
    expect(w.items[0].reason).toBe('Held by the word check')
  })

  it("stores a clean 'pass' as passed (added) and a 'hold' as held with the task's reason", async () => {
    const { deps } = mkDeps()
    const res = await post(deps, body([
      item({ sourceId: 'a' }),
      item({ sourceId: 'b', verdict: 'hold', reason: 'Tone is pushy' }),
      item({ sourceId: 'c', verdict: 'hold' }),
    ]))
    expect(await result(res)).toEqual({ items: ['added', 'held', 'held'] })
    const w = (deps.add as ReturnType<typeof vi.fn>).mock.calls[0][0] as ContentWrite
    expect(w.runId).toBe(RUN)
    expect(w.items.map((i) => [i.screen, i.reason])).toEqual([['passed', undefined], ['held', 'Tone is pushy'], ['held', 'Held by the task']])
  })

  it('maps each source to the live check word', async () => {
    const { deps } = mkDeps()
    await post(deps, body([
      item({ sourceId: '1' }),
      item({ source: 'podcastindex', sourceId: '2', forSlug: 'podcast' }),
      item({ source: 'youtube', sourceId: '3', forSlug: 'stretch', url: 'https://www.youtube.com/watch?v=3' }),
    ]))
    const w = (deps.add as ReturnType<typeof vi.fn>).mock.calls[0][0] as ContentWrite
    expect(w.items.map((i) => i.source)).toEqual(['recipe_api', 'podcast_index', 'youtube'])
  })

  it('answers known for what is already stored and the rest in input order', async () => {
    const { deps } = mkDeps({ add: vi.fn(async () => [true, false, true]) })
    const res = await post(deps, body([item({ sourceId: 'a' }), item({ sourceId: 'b' }), item({ sourceId: 'c', verdict: 'hold' })]))
    expect(await result(res)).toEqual({ items: ['added', 'known', 'held'] })
  })

  it('answers runNotOpen when the precheck or the write says the run is closed', async () => {
    const closed = mkDeps({ precheck: vi.fn(async () => ({ open: false, slugs: SLUGS })) })
    expect(await result(await post(closed.deps, body([item()])))).toEqual({ refused: 'runNotOpen' })
    expect(closed.deps.add).not.toHaveBeenCalled()
    const raced = mkDeps({ add: vi.fn(async () => 'runNotOpen' as const) })
    expect(await result(await post(raced.deps, body([item()])))).toEqual({ refused: 'runNotOpen' })
  })

  it('refuses a slug the live catalogue does not have', async () => {
    const { deps } = mkDeps({ precheck: vi.fn(async () => ({ open: true, slugs: ['oats'] })) })
    const out = await result(await post(deps, body([item({ forSlug: 'fridge' })])))
    expect(out).toMatchObject({ refused: 'invalid' })
    expect(deps.add).not.toHaveBeenCalled()
  })

  const bad: [string, unknown][] = [
    ['not an object', 'nope'],
    ['no items', body([])],
    ['items not a list', body('x' as unknown as unknown[])],
    ['31 items', body(Array.from({ length: 31 }, (_, i) => item({ sourceId: String(i) })))],
    ['bad runId', { runId: 'x', items: [item()] }],
    ['unknown source', body([item({ source: 'tiktok' })])],
    ['no sourceId', body([item({ sourceId: '' })])],
    ['sourceId not text', body([item({ sourceId: 5 })])],
    ['empty title', body([item({ title: '   ' })])],
    ['title of 201', body([item({ title: 'a'.repeat(201) })])],
    ['http link', body([item({ url: 'http://recipes.example.test/1' })])],
    ['javascript link', body([item({ url: 'javascript:alert(1)' })])],
    ['link with space', body([item({ url: 'https://a.example.test/a b' })])],
    ['summary of 501', body([item({ summary: 'a'.repeat(501) })])],
    ['summary not text', body([item({ summary: 5 })])],
    ['zero minutes', body([item({ durationMin: 0 })])],
    ['fractional minutes', body([item({ durationMin: 1.5 })])],
    ['slug not for that source', body([item({ forSlug: 'podcast' })])],
    ['slug unknown', body([item({ forSlug: 'yoga' })])],
    ['no verdict', body([item({ verdict: undefined })])],
    ['verdict maybe', body([item({ verdict: 'maybe' })])],
    ['reason too long', body([item({ verdict: 'hold', reason: 'r'.repeat(201) })])],
    ['youtube link not the watch page of its id', body([item({ source: 'youtube', sourceId: 'abc', forSlug: 'stretch', url: 'https://evil.example.test/abc' })])],
    ['same item twice', body([item(), item()])],
    ['an item not an object', body([item(), 'x'])],
  ]
  it.each(bad)('refuses the whole POST as invalid with a one-line problem: %s', async (_name, b) => {
    const { deps } = mkDeps()
    const out = await result(await post(deps, b))
    expect(out.refused).toBe('invalid')
    expect(typeof out.problem).toBe('string')
    expect(String(out.problem)).not.toContain('\n')
    expect(deps.add).not.toHaveBeenCalled()
  })

  it('refuses the whole POST when only the last of several items is bad', async () => {
    const { deps } = mkDeps()
    const out = await result(await post(deps, body([item({ sourceId: 'a' }), item({ sourceId: 'b', url: 'http://x.test' })])))
    expect(out.refused).toBe('invalid')
    expect(deps.add).not.toHaveBeenCalled()
  })

  it('accepts exactly 30 items and an empty optional summary', async () => {
    const { deps } = mkDeps()
    const items = Array.from({ length: 30 }, (_, i) => item({ sourceId: String(i), summary: '' }))
    const out = await result(await post(deps, body(items)))
    expect((out.items as string[]).length).toBe(30)
  })

  it('answers 500 with no detail when the write throws', async () => {
    const { deps } = mkDeps({ add: vi.fn(async () => { throw new Error('secret db detail') }) })
    const res = await post(deps, body([item()]))
    expect(res.status).toBe(500)
    expect(await res.text()).not.toContain('secret')
  })

  it('looks up the slugs of the items it is given', async () => {
    const { deps } = mkDeps()
    await post(deps, body([item()]))
    expect(deps.precheck).toHaveBeenCalledWith(RUN, ['fridge'])
  })
})

describe('SQL', () => {
  it.each([['precheck', CONTENT_PRECHECK_SQL], ['stored', CONTENT_STORED_SQL], ['add', CONTENT_ADD_SQL]])('%s never binds a param as ::jsonb directly', (_n, sql) => {
    expect(sql).not.toMatch(/\$\d+::jsonb/)
  })

  it('the insert binds its JSON as text, skips known items and takes the run lock', () => {
    expect(CONTENT_ADD_SQL).toContain('$2::text::jsonb')
    expect(CONTENT_ADD_SQL).toMatch(/on conflict \(source, source_id\) do nothing/)
    expect(CONTENT_ADD_SQL).toMatch(/status = 'running'/)
    expect(CONTENT_ADD_SQL).toMatch(/for share/)
    expect(CONTENT_ADD_SQL).toContain('run_id')
  })
})

describe('row readers', () => {
  it('reads the precheck', () => {
    expect(contentPrecheckFrom({ open: true, slugs: ['a', 'b'] })).toEqual({ open: true, slugs: ['a', 'b'] })
    expect(contentPrecheckFrom(null)).toEqual({ open: false, slugs: [] })
  })

  it('reads the stored pairs into source|sourceId keys', () => {
    expect(storedFrom([{ source: 'youtube', source_id: 'v1' }, { source: 'recipe_api', source_id: '7' }])).toEqual(new Set(['youtube|v1', 'recipe_api|7']))
  })

  it('reads the write answer', () => {
    expect(contentWriteFrom({ open: false, inserted: [] }, 0)).toBe('runNotOpen')
    expect(contentWriteFrom({ open: true, inserted: [true, false] }, 2)).toEqual([true, false])
    expect(() => contentWriteFrom({ open: true, inserted: [true] }, 2)).toThrow()
    expect(() => contentWriteFrom(null, 1)).toThrow()
  })
})
