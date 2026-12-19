/**
 * Her first name on the Profile card (12-19): optional, only what Bestie should call her. Through the module
 * with the in-memory store.
 */
import { describe, expect, it } from 'vitest'
import { cleanFirstName, createMemoryBestieStore, createMemoryPhotoStore, profile, setFirstName, FIRST_NAME_MAX } from './bestie'

const MEMBER = { id: 'm1' }
const NOW = new Date('2026-12-22T06:00:00.000Z')
const setup = () => ({
  store: createMemoryBestieStore({ members: [{ id: 'm1', home_area: 'Dubai Marina' }, { id: 'm2', home_area: 'Deira' }] }),
  photos: createMemoryPhotoStore(),
})
async function firstNameOf(s: ReturnType<typeof setup>, user = MEMBER) {
  const r = await profile(s.store, s.photos, user, NOW)
  if (r.outcome !== 'profile') throw new Error(r.outcome)
  return r.profile.firstName
}

describe('cleanFirstName', () => {
  it('trims and folds inner spaces', () => {
    expect(cleanFirstName('  Sara  ')).toEqual({ ok: true, name: 'Sara' })
    expect(cleanFirstName('Mary   Jane')).toEqual({ ok: true, name: 'Mary Jane' })
  })
  it('takes names in any script, with hyphens, apostrophes and dots', () => {
    for (const n of ['Noor', 'Zoë', "D'Arcy", 'Anne-Marie', 'J.', 'نور', '美咲']) expect(cleanFirstName(n)).toEqual({ ok: true, name: n })
  })
  it('an empty name removes it', () => {
    expect(cleanFirstName('')).toEqual({ ok: true, name: null })
    expect(cleanFirstName('   ')).toEqual({ ok: true, name: null })
    expect(cleanFirstName(null)).toEqual({ ok: true, name: null })
  })
  it(`refuses more than ${FIRST_NAME_MAX} characters`, () => {
    expect(cleanFirstName('a'.repeat(FIRST_NAME_MAX))).toEqual({ ok: true, name: 'a'.repeat(FIRST_NAME_MAX) })
    expect(cleanFirstName('a'.repeat(FIRST_NAME_MAX + 1))).toEqual({ ok: false, reason: 'tooLong' })
  })
  it('refuses links, emails, handles, numbers and emoji-only', () => {
    for (const n of ['oriri.me/join', 'https://x.example', 'sara@example.test', '@sara', 'Sara 2', '💛', '-Sara', 'Sara<b>'])
      expect(cleanFirstName(n)).toEqual({ ok: false, reason: 'notAName' })
  })
  it('refuses anything that is not a string', () => {
    expect(cleanFirstName(42)).toEqual({ ok: false, reason: 'notAName' })
    expect(cleanFirstName({ name: 'Sara' })).toEqual({ ok: false, reason: 'notAName' })
  })
})

describe('setFirstName', () => {
  it('a new Member has no name on her Profile', async () => {
    expect(await firstNameOf(setup())).toBeNull()
  })
  it('saves her name and the Profile shows it', async () => {
    const s = setup()
    expect(await setFirstName(s.store, MEMBER, ' Sara ')).toEqual({ outcome: 'saved', firstName: 'Sara' })
    expect(await firstNameOf(s)).toBe('Sara')
  })
  it('changes it, and an empty name removes it', async () => {
    const s = setup()
    await setFirstName(s.store, MEMBER, 'Sara')
    await setFirstName(s.store, MEMBER, 'Noor')
    expect(await firstNameOf(s)).toBe('Noor')
    expect(await setFirstName(s.store, MEMBER, '')).toEqual({ outcome: 'saved', firstName: null })
    expect(await firstNameOf(s)).toBeNull()
  })
  it('refuses a bad name and keeps the old one', async () => {
    const s = setup()
    await setFirstName(s.store, MEMBER, 'Sara')
    expect(await setFirstName(s.store, MEMBER, 'sara@example.test')).toEqual({ outcome: 'invalid', reason: 'notAName' })
    expect(await firstNameOf(s)).toBe('Sara')
  })
  it('touches only her own name', async () => {
    const s = setup()
    await setFirstName(s.store, MEMBER, 'Sara')
    expect(await firstNameOf(s, { id: 'm2' })).toBeNull()
  })
  it('needs her to have Joined', async () => {
    expect(await setFirstName(setup().store, { id: 'nobody' }, 'Sara')).toEqual({ outcome: 'notJoined' })
  })
})

describe('the Profile counts her Full days', () => {
  it('Full and Big closed days count, Light ones do not', async () => {
    const s = setup()
    await s.store.upsertClosedDay('m1', '2026-12-19', 'light', NOW)
    await s.store.upsertClosedDay('m1', '2026-12-20', 'full', NOW)
    await s.store.upsertClosedDay('m1', '2026-12-21', 'big', NOW)
    await s.store.upsertClosedDay('m2', '2026-12-21', 'big', NOW)
    const r = await profile(s.store, s.photos, MEMBER, NOW)
    if (r.outcome !== 'profile') throw new Error(r.outcome)
    expect(r.profile.fullDays).toBe(2)
  })
})
