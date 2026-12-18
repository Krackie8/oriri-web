/**
 * Bestie game, step 1, task 5: the profile picture and the badges on the Profile (server side).
 * Through the module with the in-memory store and photo store.
 */
import { describe, expect, it, vi } from 'vitest'
import {
  checkIn, createMemoryBestieStore, createMemoryPhotoStore, deleteProfilePhoto, profile, profilePhotoUrl, setProfilePhoto, todayPlan, MAX_PHOTO_BYTES, type ProfileView,
} from './bestie'

const MEMBER = { id: 'm1' }
const NOW = new Date('2026-12-22T06:00:00.000Z')
const later = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000)

const seg = (marker: number, payload: number[]) => [0xff, marker, ((payload.length + 2) >> 8) & 0xff, (payload.length + 2) & 0xff, ...payload]
const ascii = (s: string) => [...s].map((ch) => ch.charCodeAt(0))
const jfif = seg(0xe0, [...ascii('JFIF'), 0, 1, 1, 0, 0, 1, 0, 1, 0, 0])
const exifWithGps = seg(0xe1, [...ascii('Exif'), 0, 0, ...ascii('GPS 25.0800N 55.1400E')])
const dqt = seg(0xdb, [0, ...new Array(64).fill(1)])
const sos = [...seg(0xda, [1, 1, 0, 0, 63, 0]), 0x12, 0x34, 0xff, 0x00, 0x56, 0xff, 0xd9]
const JPEG = new Uint8Array([0xff, 0xd8, ...jfif, ...exifWithGps, ...dqt, ...sos])
const CLEAN = new Uint8Array([0xff, 0xd8, ...jfif, ...dqt, ...sos])

const setup = () => ({
  store: createMemoryBestieStore({ members: [{ id: 'm1', home_area: 'Dubai Marina' }] }),
  photos: createMemoryPhotoStore(),
})
async function view(s: ReturnType<typeof setup>, now = NOW): Promise<ProfileView> {
  const r = await profile(s.store, s.photos, MEMBER, now)
  if (r.outcome !== 'profile') throw new Error(r.outcome)
  return r.profile
}

describe('profile picture', () => {
  it('a new Member has no picture and no badges', async () => {
    const s = setup()
    const p = await view(s)
    expect(p.photoUrl).toBeNull()
    expect(p.badges).toEqual([])
  })

  it('an upload sets the photo URL and earns That is me, once', async () => {
    const s = setup()
    const r = await setProfilePhoto(s.store, s.photos, MEMBER, JPEG, NOW)
    expect(r.outcome).toBe('saved')
    expect(r.newBadges?.map((b) => b.key)).toEqual(['thats_me'])
    const p = await view(s, later(1))
    expect(p.photoUrl).toContain('m1/profile.jpg')
    expect(p.badges.map((b) => b.key)).toEqual(['thats_me'])
    expect(p.badges[0]).toMatchObject({ name: "That's me", earnedAt: NOW.toISOString() })
    expect(await profilePhotoUrl(s.store, s.photos, 'm1')).toContain('m1/profile.jpg')
  })

  it('a second upload overwrites the file and earns no second badge', async () => {
    const s = setup()
    await setProfilePhoto(s.store, s.photos, MEMBER, JPEG, NOW)
    const r = await setProfilePhoto(s.store, s.photos, MEMBER, JPEG, later(5))
    expect(r.outcome).toBe('saved')
    expect(r.newBadges ?? []).toEqual([])
    expect([...s.photos.files.keys()]).toEqual(['m1/profile.jpg'])
    expect((await view(s, later(6))).badges).toHaveLength(1)
  })

  it('deleting removes the photo and the file, and That is me stays', async () => {
    const s = setup()
    await setProfilePhoto(s.store, s.photos, MEMBER, JPEG, NOW)
    expect((await deleteProfilePhoto(s.store, s.photos, MEMBER)).outcome).toBe('deleted')
    const p = await view(s, later(1))
    expect(p.photoUrl).toBeNull()
    expect(p.badges.map((b) => b.key)).toEqual(['thats_me'])
    expect(s.photos.files.size).toBe(0)
  })

  it('deleting with no photo is not found', async () => {
    const s = setup()
    expect((await deleteProfilePhoto(s.store, s.photos, MEMBER)).outcome).toBe('notFound')
  })

  it('strips the metadata (location included) before storing', async () => {
    const s = setup()
    await setProfilePhoto(s.store, s.photos, MEMBER, JPEG, NOW)
    const stored = s.photos.files.get('m1/profile.jpg')!
    expect([...stored]).toEqual([...CLEAN])
    expect(new TextDecoder('latin1').decode(stored)).not.toContain('GPS')
  })

  it('refuses what is not a JPEG, is too big, or comes from a non-Member, and stores nothing', async () => {
    const s = setup()
    expect((await setProfilePhoto(s.store, s.photos, MEMBER, new Uint8Array([0x89, 0x50, 0x4e, 0x47]), NOW)).outcome).toBe('notJpeg')
    expect((await setProfilePhoto(s.store, s.photos, MEMBER, new Uint8Array(MAX_PHOTO_BYTES + 1), NOW)).outcome).toBe('tooLarge')
    expect((await setProfilePhoto(s.store, s.photos, { id: 'nobody' }, JPEG, NOW)).outcome).toBe('notJoined')
    expect((await deleteProfilePhoto(s.store, s.photos, { id: 'nobody' })).outcome).toBe('notJoined')
    expect(s.photos.files.size).toBe(0)
    expect((await view(s)).badges).toEqual([])
  })

  it('badges are listed newest first', async () => {
    const s = setup()
    await s.store.awardBadges('m1', [{ key: 'hello_bestie', completionId: null }], NOW)
    await setProfilePhoto(s.store, s.photos, MEMBER, JPEG, later(30))
    expect((await view(s, later(31))).badges.map((b) => b.key)).toEqual(['thats_me', 'hello_bestie'])
  })

  it('the Profile never carries minutes or hours', async () => {
    const s = setup()
    await setProfilePhoto(s.store, s.photos, MEMBER, JPEG, NOW)
    const json = JSON.stringify(await view(s, later(1)))
    const keys = [...json.matchAll(/"([^"]+)":/g)].map((m) => m[1])
    expect(keys.filter((k) => /minute|hour/i.test(k))).toEqual([])
  })
})

describe('a photo link that cannot be signed', () => {
  const failing = () => {
    const s = setup()
    s.photos.signedUrl = async (path) => { throw new Error(`storage is down for ${path}`) }
    return s
  }

  it('leaves the photo link null and the Profile still loads', async () => {
    const s = failing()
    await setProfilePhoto(s.store, s.photos, MEMBER, JPEG, NOW)
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    expect(await profilePhotoUrl(s.store, s.photos, 'm1')).toBeNull()
    expect(log).toHaveBeenCalledTimes(1)
    expect(String(log.mock.calls[0][0])).not.toContain('m1')
    log.mockRestore()
    const p = await view(s, later(1))
    expect(p.photoUrl).toBeNull()
    expect(p.badges.map((b) => b.key)).toEqual(['thats_me'])
  })

  it('the today reply still carries her plan (she stays a Member)', async () => {
    const s = failing()
    await setProfilePhoto(s.store, s.photos, MEMBER, JPEG, NOW)
    await checkIn(s.store, MEMBER, { energy: 'low', minutes: 120, budgetAed: 250, goal: 'unwind' }, later(1))
    // As the /bestie/plan/today route builds its reply.
    const [plan, photoUrl] = await Promise.all([todayPlan(s.store, MEMBER, later(2)), profilePhotoUrl(s.store, s.photos, 'm1')])
    expect(plan).not.toBeNull()
    expect(photoUrl).toBeNull()
  })

  it('an upload is still saved and still earns That is me', async () => {
    const s = failing()
    const r = await setProfilePhoto(s.store, s.photos, MEMBER, JPEG, NOW)
    expect(r.outcome).toBe('saved')
    expect(r.newBadges?.map((b) => b.key)).toEqual(['thats_me'])
    // As the POST /bestie/me/photo route builds its reply after the save.
    expect(await profilePhotoUrl(s.store, s.photos, 'm1')).toBeNull()
  })
})
