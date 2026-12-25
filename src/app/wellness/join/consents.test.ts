import { describe, expect, it } from 'vitest'
import { BESTIE_PURPOSES, CONSENT_VERSION as SERVER_VERSION } from '../../../../supabase/functions/server/join'
import { BESTIE_COVERS, CONSENT_VERSION, JOIN_BOXES } from './consents'

describe('the join screen consents (DEC-029)', () => {
  it('are two short boxes: terms, then Make Bestie mine', () => {
    expect(JOIN_BOXES.map((b) => b.key)).toEqual(['terms', 'bestie'])
    expect(JOIN_BOXES.map((b) => b.label)).toEqual([
      'I agree to Oriri’s terms and privacy notice.',
      'Make Bestie mine: learn what I love from my Check-ins.',
    ])
  })

  it('name the version of their wording, the one the server records', () => {
    expect(CONSENT_VERSION).toBe(SERVER_VERSION)
  })

  it('require only terms', () => {
    expect(JOIN_BOXES.filter((b) => b.required).map((b) => b.key)).toEqual(['terms'])
  })

  it('never ask about marketing at Join', () => {
    expect(JOIN_BOXES.some((b) => /email|news|offer|marketing/i.test(b.label))).toBe(false)
  })

  it('say Make Bestie mine covers exactly the purposes the edge function records for it', () => {
    expect([...BESTIE_COVERS]).toEqual([...BESTIE_PURPOSES])
  })
})
