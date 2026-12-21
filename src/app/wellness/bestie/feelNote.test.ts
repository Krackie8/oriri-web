import { describe, expect, it } from 'vitest'
import { feelNote } from './feelNote'

describe('feelNote (DEC-068): promises only what Bestie does', () => {
  it('promises a change only to a Member whose Bestie may learn', () => {
    expect(feelNote('loved', 'learns')).toMatch(/plan more like this/)
    expect(feelNote('skip', 'learns')).toMatch(/leave this one out/)
    for (const who of ['saved', 'visitor'] as const)
      for (const f of ['loved', 'ok', 'skip'] as const) expect(feelNote(f, who)).not.toMatch(/will plan|leave this|in the mix/)
  })
  it('says how to turn learning on, or to Join', () => {
    expect(feelNote('loved', 'saved')).toMatch(/Make Bestie mine/)
    expect(feelNote('loved', 'visitor')).toMatch(/Join free/)
  })
  it('says nothing when she takes it back', () => expect(feelNote(null, 'learns')).toBe(''))
})
