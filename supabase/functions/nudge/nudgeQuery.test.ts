import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import * as q from './nudgeQuery'

const read = (p: string) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n')

// The twin pipes each test file through stdin, so it cannot import the statements: the twin test
// embeds them, and this keeps the two identical.
describe.each(Object.entries(q))('%s', (_name, sql) => {
  it('is one statement with no semicolon', () => expect(sql).not.toContain(';'))
  it('is embedded unchanged in the twin test', () => {
    expect(read('supabase/tests/push_store.test.sql')).toContain(sql.replace(/\r\n/g, '\n'))
  })
})
