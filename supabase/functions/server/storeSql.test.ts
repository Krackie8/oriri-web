/**
 * The Postgres store's SQL in index.tsx is replayed in the twin with literals, which cannot show how the
 * driver binds a parameter. postgres.js encodes a JS string bound to ::jsonb as JSON again, so
 * `${JSON.stringify(x)}::jsonb` arrives as a JSON string, not an array (#73: every tick failed on live
 * with "cannot call jsonb_to_recordset on a non-array"). Bind JSON with tx.json(x) instead.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const src = readFileSync(new URL('./index.tsx', import.meta.url), 'utf8')

describe('the Postgres store binds JSON the way postgres.js expects', () => {
  it('the Catalogue read gates on approval and end date', () => {
    expect(src).toContain("status = 'approved'")
    expect(src).toContain("ends_on >= (now() at time zone 'Asia/Dubai')::date")
  })
  it('never casts a JSON.stringify(...) parameter to jsonb', () => {
    expect(src.match(/\$\{JSON\.stringify\([^}]*\)\}::jsonb/g) ?? []).toEqual([])
  })
  it('the points and Level inserts use tx.json (a floor, so the guard cannot pass on nothing)', () => {
    expect(src).toContain('jsonb_to_recordset(${tx.json(points)}::jsonb)')
    expect(src).toContain('jsonb_to_recordset(${tx.json(ch.newLevelRows)}::jsonb)')
    expect(src).toContain('jsonb_to_recordset(${tx.json(awards)}::jsonb)')
  })
})

describe('a Check-in with focus', () => {
  // An enum array bound directly depends on how the driver encodes it; as text it is always '{meal,move}'.
  it('binds her Pillars as text, in the order she tapped them', () => {
    expect(src).toContain("${c.focus && `{${c.focus.join(',')}}`}::text::bestie.pillar[]")
  })
  // `pillar::text` is also called pillar, so a bare `order by pillar` sorts the names, not the Pillars.
  it("reads a plan's Suggestions in Pillar order", () => {
    expect(src).toContain('order by s.pillar, s.created_at, s.id')
  })
})

describe('two writes of hers cannot cross', () => {
  it.each(['setOutcome', 'recordSwap', 'recordCompletion', 'undoCompletion', 'recordPlan'])('%s locks her member row before it touches a Suggestion', (name) => {
    const body = src.slice(src.indexOf(`  async ${name}(`)).split('\n  },')[0]
    const lock = body.indexOf('from bestie.members where id =')
    expect(lock).toBeGreaterThan(0)
    expect(body.slice(lock)).toMatch(/^.* for update`/)
    expect(body.indexOf('bestie.suggestions')).toBeGreaterThan(lock)
  })
  it.each(['recordCompletion', 'addReflection'])('%s decides the points under that lock', (name) => {
    const body = src.slice(src.indexOf(`  async ${name}(`)).split('\n  },')[0]
    const lock = body.indexOf('from bestie.members where id =')
    expect(lock).toBeGreaterThan(0)
    expect(body.indexOf('decide(await dayCompletions(')).toBeGreaterThan(lock)
  })
})

describe('own activities', () => {
  const body = (name: string) => src.slice(src.indexOf(`  async ${name}(`)).split('\n  },')[0]
  it('adding decides under her row lock, and undo reverses under it', () => {
    for (const [name, then] of [['addOwn', 'decide(await ownRows('], ['undoOwn', 'update bestie.own_activities']]) {
      const lock = body(name).indexOf('from bestie.members where id =')
      expect(lock, name).toBeGreaterThan(0)
      expect(body(name).slice(lock)).toMatch(/^.* for update`/)
      expect(body(name).indexOf(then), name).toBeGreaterThan(lock)
    }
  })
  it('reads its day as text and binds its points as JSON', () => {
    expect(src).toContain("to_char(o.day, 'YYYY-MM-DD') as day")
    expect(body('addOwn')).toContain('jsonb_to_recordset(${tx.json(award)}::jsonb)')
  })
  it('never logs an error whole: a refused row would carry her words', () => {
    const routes = src.slice(src.indexOf("app.get('/make-server-a278ea32/bestie/own'"), src.indexOf('// Her thought on a Me Time'))
    expect(routes.match(/ownFailed\(c, /g)).toHaveLength(5)
    expect(routes).not.toContain('console.log')
  })
})

describe('the morning store reads dates as text (#74)', () => {
  // postgres.js turns a date column into a JS Date; the module compares YYYY-MM-DD strings.
  it('every date it reads comes through to_char', () => {
    expect(src).toContain("to_char(plan_date, 'YYYY-MM-DD') as day")
    expect(src).toContain("to_char(show_on, 'YYYY-MM-DD') as show_on")
    expect(src).toContain("to_char(ends_on, 'YYYY-MM-DD') as ends_on")
    expect(src).toContain("to_char(shown_on, 'YYYY-MM-DD') as shown_on")
    expect(src).toContain("to_char(m.created_at at time zone 'Asia/Dubai', 'YYYY-MM-DD') as joined_on")
  })
})
