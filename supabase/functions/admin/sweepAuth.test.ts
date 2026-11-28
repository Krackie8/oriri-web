import { describe, expect, it } from 'vitest'
import { Hono } from 'hono'
import { sweepAuth, tokensMatch } from './sweepAuth'

const run = async (token: string | null, header?: string) => {
  const app = new Hono()
  app.get('/x', (c) => sweepAuth(c, token) ?? c.json({ ok: true }))
  const res = await app.request('/x', { headers: header ? { Authorization: header } : {} })
  return res.status
}

describe('sweepAuth', () => {
  it('lets the right token through', async () => expect(await run('abc', 'Bearer abc')).toBe(200))
  it('401 with no header, a wrong token or a wrong scheme', async () => {
    expect(await run('abc')).toBe(401)
    expect(await run('abc', 'Bearer abd')).toBe(401)
    expect(await run('abc', 'Bearer ab')).toBe(401)
    expect(await run('abc', 'Bearer abcd')).toBe(401)
    expect(await run('abc', 'abc')).toBe(401)
    expect(await run('abc', 'Bearer ')).toBe(401)
  })
  it('503 when no token is set, even for a header that looks right', async () => {
    expect(await run(null, 'Bearer abc')).toBe(503)
    expect(await run('', 'Bearer ')).toBe(503)
    expect(await run(null)).toBe(503)
  })
})

describe('tokensMatch', () => {
  it('compares bytes, including multi-byte text', () => {
    expect(tokensMatch('abc', 'abc')).toBe(true)
    expect(tokensMatch('abc', 'abd')).toBe(false)
    expect(tokensMatch('abc', 'abcd')).toBe(false)
    expect(tokensMatch('é', 'é')).toBe(true)
    expect(tokensMatch('é', 'e')).toBe(false)
  })
})
