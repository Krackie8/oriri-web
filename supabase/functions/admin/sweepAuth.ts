/**
 * The sweep door's auth: one shared secret (SWEEP_TOKEN) sent as a Bearer token by the weekly cloud
 * task, the only caller. Never an admin JWT, and the secret opens nothing else.
 * Deno-free so vitest can import it under Node; index.tsx reads the env var.
 */

import type { Context } from 'hono'

/** Equal-length byte compare with no early exit on content; a length mismatch is a fail. */
export function tokensMatch(given: string, expected: string): boolean {
  const enc = new TextEncoder()
  const a = enc.encode(given)
  const b = enc.encode(expected)
  let diff = a.length ^ b.length
  const n = Math.max(a.length, b.length)
  for (let i = 0; i < n; i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0)
  return diff === 0
}

/** null when authorised; otherwise 503 (no token set) or 401. */
export function sweepAuth(c: Context, token: string | null): Response | null {
  if (!token) return c.json({ error: 'Not available' }, 503)
  const header = c.req.header('Authorization')
  const given = header?.startsWith('Bearer ') ? header.slice(7).trim() : ''
  if (!given || !tokensMatch(given, token)) return c.json({ error: 'Unauthorized' }, 401)
  return null
}
