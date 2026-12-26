import { describe, expect, it, vi } from 'vitest'
import { Hono } from 'hono'
import { readFileSync } from 'node:fs'
import { createAdminApp, type AdminDeps } from './app'
import { DECIDE_IDEA_SQL, IDEAS_SQL, decideIdea, getIdeas, ideasFrom, type ActivityIdeasDeps } from './activityIdeas'

const JLT = 'Jumeirah Lake Towers (JLT)'
const row = (activity: string, over = {}) => ({ activity, pillar: 'move', times: 4, withSomeone: 3, areas: [{ area: JLT, times: 2 }], decision: null, ...over })

describe('ideasFrom', () => {
  it('names the activity, how often, how often in company, and the areas', () => {
    expect(ideasFrom({ entries: 9, missed: 2, live: ['yoga'], ideas: [row('padel')] })).toEqual({
      entries: 9, missed: 2,
      ideas: [{ activity: 'padel', pillar: 'move', phrase: 'Play padel', times: 4, withSomeone: 3, areas: [{ area: 'JLT', times: 2 }], decision: null }],
    })
  })
  it('leaves out what Bestie already suggests, until it is retired, and any key that left the list', () => {
    const names = (live: string[]) => ideasFrom({ live, ideas: [row('yoga'), row('padel'), row('gone')] }).ideas.map((i) => i.activity)
    expect(names(['yoga'])).toEqual(['padel'])
    expect(names([])).toEqual(['yoga', 'padel'])
  })
  it('passes on nothing else, whatever arrives', () => {
    const text = JSON.stringify(ideasFrom({ live: [], ideas: [row('padel', { member_id: 'm1', body: 'Met Sara', photo_path: 'p', created_at: '2026-12-26' })] }))
    expect(text).not.toMatch(/m1|Sara|photo|2026/)
    expect(ideasFrom(null)).toEqual({ ideas: [], missed: 0, entries: 0 })
  })
})

describe('the SQL', () => {
  it('is the one the database test runs', () => {
    const norm = (x: string) => x.replace(/\r\n/g, '\n')
    expect(norm(readFileSync('supabase/tests/own_activities.test.sql', 'utf8'))).toContain(norm(IDEAS_SQL))
  })
  it('counts only live entries of Members who said yes', () => {
    expect(IDEAS_SQL).toContain('o.undone_at is null')
    expect(IDEAS_SQL).toContain("c.purpose = 'personalisation'")
    expect(IDEAS_SQL).toContain('order by c.recorded_at desc limit 1')
  })
  it("never selects her words, her photo or a date, and uses her id only to look up her Consent", () => {
    expect(IDEAS_SQL).not.toMatch(/\bbody\b|photo_path|created_at|\bday\b/)
    expect(IDEAS_SQL.match(/member_id/g)).toHaveLength(2)
    expect(DECIDE_IDEA_SQL).not.toMatch(/member|body/)
  })
})

const app = (over: Partial<ActivityIdeasDeps> = {}) => {
  const deps: ActivityIdeasDeps = { ideas: vi.fn(async () => ({ live: [], ideas: [row('padel')] })), decide: vi.fn(async () => {}), ...over }
  const a = new Hono()
  a.get('/ideas', (c) => getIdeas(c, deps))
  a.post('/ideas/:activity/:pillar', (c) => decideIdea(c, deps, { id: 'admin-1' } as never))
  const send = (path: string, body: unknown) => a.request(path, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } })
  return { a, deps, send }
}

describe('the handlers', () => {
  it('lists, and stores a decision or takes it back', async () => {
    const { a, deps, send } = app()
    expect((await (await a.request('/ideas')).json()).data.ideas[0].phrase).toBe('Play padel')
    for (const decision of ['use', 'no', null]) expect((await send('/ideas/padel/move', { decision })).status).toBe(200)
    expect((deps.decide as ReturnType<typeof vi.fn>).mock.calls).toEqual([['admin-1', 'padel', 'move', 'use'], ['admin-1', 'padel', 'move', 'no'], ['admin-1', 'padel', 'move', null]])
  })
  it('refuses anything else, and writes nothing', async () => {
    const { deps, send } = app()
    expect((await send('/ideas/nope/move', { decision: 'use' })).status).toBe(404)
    expect((await send('/ideas/padel/sleep', { decision: 'use' })).status).toBe(404)
    for (const body of [{}, { decision: 'yes' }, null]) expect((await send('/ideas/padel/move', body)).status).toBe(400)
    expect(deps.decide).not.toHaveBeenCalled()
  })
  it('a failure is 500 with no detail', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const boom = async () => { throw new Error('secret') }
    const { a, send } = app({ ideas: boom, decide: boom })
    for (const res of [await a.request('/ideas'), await send('/ideas/padel/move', { decision: 'use' })]) {
      expect(res.status).toBe(500)
      expect(await res.text()).not.toContain('secret')
    }
    spy.mockRestore()
  })
})

describe('who may ask', () => {
  it('only an admin: 401 signed out, 403 for a Member, and nothing is read or written', async () => {
    const activityIdeas = { ideas: vi.fn(async () => null), decide: vi.fn(async () => {}) }
    const deps = {
      isAdmin: async (id: string) => id === 'a', userFromToken: async (t: string) => (t ? { id: t, email: 'x@example.test', signedInAt: null } : null), activityIdeas,
    } as unknown as AdminDeps
    const call = (method: string, path: string, token?: string) => createAdminApp(deps).request(path, {
      method, headers: token ? { Authorization: `Bearer ${token}` } : {}, ...(method === 'POST' ? { body: '{"decision":"use"}' } : {}),
    })
    for (const [method, path] of [['GET', '/admin/catalogue/ideas'], ['POST', '/admin/catalogue/ideas/padel/move']]) {
      expect((await call(method, path)).status).toBe(401)
      expect((await call(method, path, 'm')).status).toBe(403)
    }
    expect(activityIdeas.ideas).not.toHaveBeenCalled()
    expect(activityIdeas.decide).not.toHaveBeenCalled()
    expect((await call('GET', '/admin/catalogue/ideas', 'a')).status).toBe(200)
    expect((await call('POST', '/admin/catalogue/ideas/padel/move', 'a')).status).toBe(200)
  })
})
