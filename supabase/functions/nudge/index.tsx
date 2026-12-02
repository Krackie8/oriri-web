/**
 * The `nudge` edge function (DEC-038). One route, POST /nudge/run, called by pg_cron at 07:30 Dubai
 * with the header x-nudge-token = the Vault secret `nudge_token` (made inside the database, so it is
 * never typed or copied anywhere; the cron job reads the same secret). Deployed with --no-verify-jwt: the token is its only door.
 * The rules live in nudge.ts; this file wires Postgres (as service_role) and web-push (VAPID).
 */
import postgres from 'npm:postgres@3.4.5'
import webpush from 'npm:web-push@3.6.7'
import { runNudge, tokenMatches, type Candidate, type Message, type NudgeDeps, type SendResult } from './nudge.ts'
import {
  NUDGE_CANDIDATES_SQL, NUDGE_CLAIM_SQL, NUDGE_FAILED_SQL, NUDGE_LINES_SQL, NUDGE_OK_SQL, NUDGE_REMOVE_SQL,
} from './nudgeQuery.ts'

let sqlClient: any
const db = () => (sqlClient ??= postgres(Deno.env.get('SUPABASE_DB_URL')!, { max: 2, prepare: false }))

async function asService<T>(statement: string, params: unknown[]): Promise<T[]> {
  return await db().begin(async (tx: any) => {
    await tx`set local role service_role`
    return tx.unsafe(statement, params)
  })
}

// Read once per instance: the token never leaves the database except into this comparison.
let tokenCache: string | null = null
async function expectedToken(): Promise<string | null> {
  if (tokenCache) return tokenCache
  const rows = await db()`select decrypted_secret from vault.decrypted_secrets where name = 'nudge_token'`
  tokenCache = (rows[0] as { decrypted_secret?: string } | undefined)?.decrypted_secret ?? null
  return tokenCache
}

let vapidReady = false
function vapid(): boolean {
  if (vapidReady) return true
  const pub = Deno.env.get('VAPID_PUBLIC_KEY')
  const priv = Deno.env.get('VAPID_PRIVATE_KEY')
  const subject = Deno.env.get('VAPID_SUBJECT')
  if (!pub || !priv || !subject) return false
  webpush.setVapidDetails(subject, pub, priv)
  vapidReady = true
  return true
}

async function send(c: Candidate, m: Message): Promise<SendResult> {
  try {
    await webpush.sendNotification(
      { endpoint: c.endpoint, keys: { p256dh: c.p256dh, auth: c.auth } },
      JSON.stringify(m),
      { TTL: 4 * 3600, urgency: 'normal' },
    )
    return 'ok'
  } catch (e) {
    const status = (e as { statusCode?: number } | null)?.statusCode
    if (status === 404 || status === 410) return 'gone'
    console.log(`nudge: push service answered ${status ?? 'with an error'} for subscription ${c.subscriptionId}`)
    return 'failed'
  }
}

const deps: NudgeDeps = {
  candidates: async (today) =>
    (await asService<any>(NUDGE_CANDIDATES_SQL, [today])).map((r) => ({
      subscriptionId: r.id, memberId: r.member_id, endpoint: r.endpoint, p256dh: r.p256dh, auth: r.auth, lastCheckInDay: r.last_day ?? null,
    })),
  lines: async () =>
    (await asService<any>(NUDGE_LINES_SQL, [])).map((r) => ({
      id: r.id, body: r.body, author: r.author, goal: r.goal, pillar: r.pillar, energy: r.energy, moment: r.moment, showOn: r.show_on,
    })),
  claim: async (memberId, day, kind) => (await asService(NUDGE_CLAIM_SQL, [memberId, day, kind])).length > 0,
  send,
  markOk: async (id) => void (await asService(NUDGE_OK_SQL, [id])),
  markFailed: async (id) => void (await asService(NUDGE_FAILED_SQL, [id])),
  remove: async (id) => void (await asService(NUDGE_REMOVE_SQL, [id])),
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

Deno.serve(async (req) => {
  const path = new URL(req.url).pathname
  if (req.method !== 'POST' || !path.endsWith('/nudge/run')) return json({ success: false, error: 'Not found' }, 404)
  if (!tokenMatches(req.headers.get('x-nudge-token'), await expectedToken())) return json({ success: false, error: 'Unauthorized' }, 401)
  if (!vapid()) return json({ success: false, error: 'Push keys not configured' }, 500)
  try {
    const result = await runNudge(deps, new Date())
    console.log(`nudge: ${JSON.stringify(result)}`)
    return json({ success: true, ...result })
  } catch (e) {
    console.log(`nudge: run failed: ${(e as { message?: string } | null)?.message}`)
    return json({ success: false, error: 'Run failed' }, 500)
  }
})
