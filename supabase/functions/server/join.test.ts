import { describe, expect, it } from 'vitest'
import { DUBAI_AREAS } from '../../../src/app/wellness/content'
import { BESTIE_PURPOSES, CHOICE_PURPOSES, CONSENT_PURPOSES, CONSENT_VERSION, HOME_AREAS, PREVIOUS_CONSENT_VERSION, choicesOf, createMemoryJoinStore, join, memberOf, setChoice } from './join'

const NOW = new Date('2026-11-16T08:00:00.000Z')
const ME = { id: 'u-1', email: 'Me@X.com' }

const valid = {
  adult: true,
  homeArea: 'Dubai Marina',
  instagram: '',
  consents: { terms: true, bestie: true },
}

/** The six-box Join (before 2026-11-30), still accepted from a page loaded before the release. */
const legacy = {
  ...valid,
  consents: { terms: true, location: false, wellness_signals: true, personalisation: false, push: false, marketing: true },
}

describe('the wording she agrees to', () => {
  it('is the Join tick of 2026-12-25', () => {
    expect(CONSENT_VERSION).toBe('2026-12-25')
  })
})

describe('join', () => {
  it('creates a Member in Dubai with her home area and 18+ time; box 2 records its four purposes, and marketing is not asked', async () => {
    const store = createMemoryJoinStore()
    const r = await join(store, ME, valid, NOW)
    expect(r).toEqual({ outcome: 'joined', member: { city: 'dubai', homeArea: 'Dubai Marina', instagram: null } })
    expect(store.members.get('u-1')).toMatchObject({ city: 'dubai', home_area: 'Dubai Marina', adult_confirmed_at: NOW.toISOString() })
    expect(store.consents.map((c) => c.purpose)).toEqual(['terms', ...BESTIE_PURPOSES])
    for (const c of store.consents) {
      expect(c).toEqual({ member_id: 'u-1', purpose: c.purpose, version: PREVIOUS_CONSENT_VERSION, granted: true, recorded_at: NOW.toISOString() })
    }
    expect(store.consents.find((c) => c.purpose === 'marketing')).toBeUndefined()
  })

  it('records the four box 2 purposes as refused when box 2 is left unticked', async () => {
    const store = createMemoryJoinStore()
    await join(store, ME, { ...valid, consents: { terms: true, bestie: false } }, NOW)
    expect(store.consents.filter((c) => c.granted).map((c) => c.purpose)).toEqual(['terms'])
    expect(store.consents.filter((c) => !c.granted).map((c) => c.purpose)).toEqual([...BESTIE_PURPOSES])
  })

  it('never records marketing at Join, even if a page sends it with box 2', async () => {
    const store = createMemoryJoinStore()
    await join(store, ME, { ...valid, consents: { terms: true, bestie: true, marketing: true } }, NOW)
    expect(store.consents.some((c) => c.purpose === 'marketing')).toBe(false)
  })

  it('still records all six, separately, from the six-box page (old version)', async () => {
    const store = createMemoryJoinStore()
    await join(store, ME, legacy, NOW)
    expect(store.consents).toHaveLength(6)
    for (const purpose of CONSENT_PURPOSES) {
      expect(store.consents).toContainEqual({ member_id: 'u-1', purpose, version: '2026-11-16', granted: legacy.consents[purpose], recorded_at: NOW.toISOString() })
    }
  })

  it('refuses without the 18+ confirmation, and writes nothing', async () => {
    const store = createMemoryJoinStore()
    const r = await join(store, ME, { ...valid, adult: false }, NOW)
    expect(r).toMatchObject({ outcome: 'invalid' })
    expect(store.members.size).toBe(0)
    expect(store.consents).toHaveLength(0)
  })

  it('refuses without the terms consent', async () => {
    const store = createMemoryJoinStore()
    const r = await join(store, ME, { ...valid, consents: { ...valid.consents, terms: false } }, NOW)
    expect(r).toMatchObject({ outcome: 'invalid' })
    expect(store.members.size).toBe(0)
  })

  it('refuses a home area that is not on the list', async () => {
    const store = createMemoryJoinStore()
    expect(await join(store, ME, { ...valid, homeArea: 'Atlantis' }, NOW)).toMatchObject({ outcome: 'invalid' })
    expect(await join(store, ME, { ...valid, homeArea: undefined }, NOW)).toMatchObject({ outcome: 'invalid' })
  })

  it('treats a missing box 2 as refused, never granted', async () => {
    const store = createMemoryJoinStore()
    await join(store, ME, { ...valid, consents: { terms: true } }, NOW)
    expect(store.consents.filter((c) => c.granted).map((c) => c.purpose)).toEqual(['terms'])
  })

  it('only counts box 2 as granted when it is exactly true', async () => {
    const store = createMemoryJoinStore()
    await join(store, ME, { ...valid, consents: { terms: true, bestie: 'yes' } }, NOW)
    expect(store.consents.filter((c) => c.granted).map((c) => c.purpose)).toEqual(['terms'])
  })

  it('keeps a self-added Instagram handle, cleaned of a leading @', async () => {
    const store = createMemoryJoinStore()
    const r = await join(store, ME, { ...valid, instagram: '  @ren.oriri_ ' }, NOW)
    expect(r).toMatchObject({ outcome: 'joined', member: { instagram: 'ren.oriri_' } })
  })

  it('refuses an Instagram handle Instagram would not allow', async () => {
    const store = createMemoryJoinStore()
    expect(await join(store, ME, { ...valid, instagram: 'bad handle!' }, NOW)).toMatchObject({ outcome: 'invalid' })
    expect(await join(store, ME, { ...valid, instagram: 'a'.repeat(31) }, NOW)).toMatchObject({ outcome: 'invalid' })
    for (const bad of ['.ren', 'ren.', 'ren..oriri']) {
      expect(await join(store, ME, { ...valid, instagram: bad }, NOW)).toMatchObject({ outcome: 'invalid' })
    }
    expect(store.members.size).toBe(0)
  })

  it('joining twice changes nothing', async () => {
    const store = createMemoryJoinStore()
    await join(store, ME, valid, NOW)
    const later = new Date('2026-11-17T08:00:00.000Z')
    const r = await join(store, ME, { ...valid, homeArea: 'Deira', consents: { terms: true } }, later)
    expect(r).toEqual({ outcome: 'alreadyJoined', member: { city: 'dubai', homeArea: 'Dubai Marina', instagram: null } })
    expect(store.consents).toHaveLength(5)
  })

  it('marks her earlier Free day lead as joined, matched by lower-cased email', async () => {
    const store = createMemoryJoinStore({ freeDayLeads: ['me@x.com'] })
    await join(store, ME, valid, NOW)
    expect(store.joinedLeads).toEqual([{ email: 'me@x.com', memberId: 'u-1', joinedAt: NOW.toISOString() }])
  })

  it('still joins when there is no Free day lead to mark', async () => {
    const store = createMemoryJoinStore()
    expect(await join(store, ME, valid, NOW)).toMatchObject({ outcome: 'joined' })
    expect(store.joinedLeads).toEqual([])
  })

  it('a Free day lead that cannot be marked does not stop her joining', async () => {
    const store = createMemoryJoinStore({ freeDayLeads: ['me@x.com'], failLeadMark: true })
    expect(await join(store, ME, valid, NOW)).toMatchObject({ outcome: 'joined' })
  })
})

describe('join credits the invite (DEC-032)', () => {
  const CODE = 'abcdefgh23'
  const codes = [{ code: CODE, member_id: 'inviter-1' }]

  it('credits the owner of an active code, with the code and the Join time', async () => {
    const store = createMemoryJoinStore({ codes })
    const r = await join(store, ME, { ...valid, ref: CODE }, NOW)
    expect(r.outcome).toBe('joined')
    expect(store.invites).toEqual([{ invitee_id: 'u-1', inviter_id: 'inviter-1', code: CODE, joined_at: NOW.toISOString() }])
  })

  it('cleans up a code in messy case and spacing', async () => {
    const store = createMemoryJoinStore({ codes })
    await join(store, ME, { ...valid, ref: ' ABCDEFGH23 ' }, NOW)
    expect(store.invites).toEqual([{ invitee_id: 'u-1', inviter_id: 'inviter-1', code: CODE, joined_at: NOW.toISOString() }])
  })

  it.each([
    ['her own code', [{ code: CODE, member_id: 'u-1' }], CODE],
    ['a revoked code', [{ code: CODE, member_id: 'inviter-1', revoked: true }], CODE],
    ['an unknown code', codes, 'zzzzzzzzzz'],
    ['something that is not a code', codes, '<script>'],
  ])('credits no one for %s, and she still joins', async (_name, known, ref) => {
    const store = createMemoryJoinStore({ codes: known })
    const r = await join(store, ME, { ...valid, ref }, NOW)
    expect(r.outcome).toBe('joined')
    expect(store.invites).toEqual([])
  })

  it('credits no one when she has already joined', async () => {
    const store = createMemoryJoinStore({ codes })
    await join(store, ME, valid, NOW)
    const r = await join(store, ME, { ...valid, ref: CODE }, NOW)
    expect(r.outcome).toBe('alreadyJoined')
    expect(store.invites).toEqual([])
  })

  it('still joins her when crediting the invite fails', async () => {
    const store = createMemoryJoinStore({ codes, failInvite: true })
    const r = await join(store, ME, { ...valid, ref: CODE }, NOW)
    expect(r.outcome).toBe('joined')
    expect(store.members.has('u-1')).toBe(true)
    expect(store.invites).toEqual([])
  })
})

describe('memberOf', () => {
  it('is null before she joins, and her Member after', async () => {
    const store = createMemoryJoinStore()
    expect(await memberOf(store, 'u-1')).toBeNull()
    await join(store, ME, valid, NOW)
    expect(await memberOf(store, 'u-1')).toEqual({ city: 'dubai', homeArea: 'Dubai Marina', instagram: null })
  })
})

describe('her consent choices after Join (DEC-029)', () => {
  const LATER = new Date('2026-11-20T08:00:00.000Z')

  it('are null before she joins, and setting one refuses', async () => {
    const store = createMemoryJoinStore()
    expect(await choicesOf(store, 'u-1')).toBeNull()
    expect(await setChoice(store, 'u-1', { choice: 'marketing', granted: true }, LATER)).toEqual({ outcome: 'notJoined' })
    expect(store.consents).toHaveLength(0)
  })

  it('show box 2 as she answered it and marketing as not asked yet', async () => {
    const store = createMemoryJoinStore()
    await join(store, ME, valid, NOW)
    expect(await choicesOf(store, 'u-1')).toEqual({ bestie: true, marketing: null })
  })

  it('record a marketing yes or no as a new row, and the latest row wins', async () => {
    const store = createMemoryJoinStore()
    await join(store, ME, valid, NOW)
    expect(await setChoice(store, 'u-1', { choice: 'marketing', granted: true }, LATER)).toEqual({ outcome: 'saved', choices: { bestie: true, marketing: true } })
    const later2 = new Date('2026-11-21T08:00:00.000Z')
    expect(await setChoice(store, 'u-1', { choice: 'marketing', granted: false }, later2)).toEqual({ outcome: 'saved', choices: { bestie: true, marketing: false } })
    expect(store.consents.filter((c) => c.purpose === 'marketing')).toEqual([
      { member_id: 'u-1', purpose: 'marketing', version: PREVIOUS_CONSENT_VERSION, granted: true, recorded_at: LATER.toISOString() },
      { member_id: 'u-1', purpose: 'marketing', version: PREVIOUS_CONSENT_VERSION, granted: false, recorded_at: later2.toISOString() },
    ])
  })

  it('switch box 2 off and on as its three purposes, leaving the morning reminder (push) alone (DEC-038)', async () => {
    const store = createMemoryJoinStore()
    await join(store, ME, valid, NOW)
    expect(await setChoice(store, 'u-1', { choice: 'bestie', granted: false }, LATER)).toEqual({ outcome: 'saved', choices: { bestie: false, marketing: null } })
    const rows = store.consents.filter((c) => c.recorded_at === LATER.toISOString())
    expect(rows.map((c) => [c.purpose, c.granted])).toEqual(CHOICE_PURPOSES.map((p) => [p, false]))
    expect(CHOICE_PURPOSES).not.toContain('push')
  })

  it('a push row alone (the morning reminder) does not change box 2', async () => {
    const store = createMemoryJoinStore()
    await join(store, ME, valid, NOW)
    store.consents.push({ member_id: 'u-1', purpose: 'push', version: CONSENT_VERSION, granted: false, recorded_at: LATER.toISOString() })
    expect(await choicesOf(store, 'u-1')).toEqual({ bestie: true, marketing: null })
  })

  it('Join box 2 still records all four purposes, push included', async () => {
    const store = createMemoryJoinStore()
    await join(store, ME, valid, NOW)
    expect(store.consents.filter((c) => c.purpose === 'push').map((c) => c.granted)).toEqual([true])
    expect(BESTIE_PURPOSES).toContain('push')
  })

  it('show box 2 as on only when all three of its purposes are on (the six-box answers count)', async () => {
    const store = createMemoryJoinStore()
    await join(store, ME, legacy, NOW)
    expect(await choicesOf(store, 'u-1')).toEqual({ bestie: false, marketing: true })
  })

  it('refuse anything but box 2 or marketing with a true or false answer', async () => {
    const store = createMemoryJoinStore()
    await join(store, ME, valid, NOW)
    for (const bad of [{ choice: 'terms', granted: false }, { choice: 'push', granted: true }, { choice: 'marketing', granted: 'yes' }, null, {}]) {
      expect(await setChoice(store, 'u-1', bad, LATER), JSON.stringify(bad)).toMatchObject({ outcome: 'invalid' })
    }
    expect(store.consents).toHaveLength(5)
  })
})

describe('home areas', () => {
  it('are exactly the areas the Check-in offers', () => {
    expect([...HOME_AREAS]).toEqual([...DUBAI_AREAS])
  })
})

describe('a Consent is recorded under the words she was shown', () => {
  const versions = async (sent: Record<string, unknown>) => {
    const store = createMemoryJoinStore()
    await join(store, ME, { ...valid, ...sent }, NOW)
    return [...new Set(store.consents.map((c) => c.version))]
  }
  const LATER = new Date('2026-11-20T08:00:00.000Z')
  const switched = async (sent: Record<string, unknown>) => {
    const store = createMemoryJoinStore()
    await join(store, ME, valid, NOW)
    await setChoice(store, 'u-1', { choice: 'bestie', granted: false, ...sent }, LATER)
    return [...new Set(store.consents.filter((c) => c.recorded_at === LATER.toISOString()).map((c) => c.version))]
  }
  const CASES: [string, Record<string, unknown>, string][] = [
    ['a page from before the new words, which sends none', {}, '2026-11-30'],
    ['the new page', { consentVersion: '2026-12-25' }, '2026-12-25'],
    ['a version the server does not know', { consentVersion: '2027-01-01' }, '2026-11-30'],
    ['something that is not a version', { consentVersion: 20261225 }, '2026-11-30'],
  ]
  it.each(CASES)('at Join: %s', async (_, sent, version) => expect(await versions(sent)).toEqual([version]))
  it.each(CASES)('at a Profile switch: %s', async (_, sent, version) => expect(await switched(sent)).toEqual([version]))
})
