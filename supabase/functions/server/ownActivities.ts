/**
 * Own activities (spec 2026-12-26): something a Member did that Bestie did not suggest. She types it and picks one Pillar.
 * It counts towards her Profile and Status and goes in her Journal. It never touches her plan, ring, hours, badges or Streak.
 * Her words are hers alone: never log them, and take from them only what `pickOut` returns.
 */
import {
  MAX_PHOTO_BYTES, PILLARS, dubaiDate, ownEntry, settle,
  type Award, type BestieStore, type CompletionRow, type JournalEntry, type OwnActivityRow, type PhotoOutcome, type PhotoStore, type Pillar, type Progress,
} from './bestie.ts'
import { pickOut } from './activityWords.ts'
import { dubaiDayBounds, mealtimeOf, stripJpegMetadata } from './proof.ts'

export const MAX_OWN_TEXT = 80
export const MAX_OWN_A_DAY = 10
/** Half a usual Bestie activity: her own life counts, and Bestie's ideas mostly count double. */
const OWN_POINTS = 5
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

export type AddOwnOutcome =
  | { outcome: 'saved'; entry: JournalEntry; progress: Progress }
  | { outcome: 'notJoined' }
  | { outcome: 'noCheckIn' }
  | { outcome: 'invalid' }
  | { outcome: 'tooMany' }
export type UndoOwnOutcome = { outcome: 'undone'; progress: Progress } | { outcome: 'notJoined' } | { outcome: 'notFound' }

/**
 * What an own activity in `pillar` earns: 5 for the first paid one in that Pillar today, unless it is a Meal and a Bestie Meal
 * earned at this mealtime. Null when she has added enough for one day. She is never told which it was.
 */
export function ownAward(pillar: Pillar, at: Date, own: OwnActivityRow[], completions: CompletionRow[]): Award[] | null {
  if (own.length >= MAX_OWN_A_DAY) return null
  const mealPaid = pillar === 'meal' && completions.some((c) => c.earned && !c.undone_at && c.item_pillars?.includes('meal')
    && mealtimeOf(new Date(c.completed_at)) === mealtimeOf(at))
  return mealPaid || own.some((o) => o.earned && o.pillar === pillar) ? [] : [{ pillar, amount: OWN_POINTS }]
}

/** She adds one, on a day she has checked in. The browser names its id, so a save sent twice is stored once. */
export async function addOwn(store: BestieStore, user: { id: string }, raw: unknown, now: Date): Promise<AddOwnOutcome> {
  const member = await store.getMember(user.id)
  if (!member) return { outcome: 'notJoined' }
  const { id, text, pillar } = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const body = typeof text === 'string' ? text.trim().replace(/\s+/g, ' ') : ''
  if (typeof id !== 'string' || !UUID.test(id) || !body || [...body].length > MAX_OWN_TEXT || !PILLARS.includes(pillar as Pillar)) return { outcome: 'invalid' }
  const day = dubaiDate(now)
  if (!(await store.activePlan(member.id, day))) return { outcome: 'noCheckIn' }
  const { activity, area, withSomeone } = pickOut(body)
  const saved = await store.addOwn({
    id, member_id: member.id, day, body, pillar: pillar as Pillar, activity, area, with_someone: withSomeone, created_at: now.toISOString(),
  }, dubaiDayBounds(now), (own, completions) => ownAward(pillar as Pillar, now, own, completions))
  if (saved === 'tooMany') return { outcome: 'tooMany' }
  if (saved === 'taken') return { outcome: 'invalid' }
  return { outcome: 'saved', entry: await ownEntry(saved, NO_PHOTO), progress: await settle(store, member.id, now) }
}
/** A new entry has no photo to sign. */
const NO_PHOTO: PhotoStore = { put: async () => {}, remove: async () => {}, signedUrl: async () => '' }

/** What she has added today, oldest first, as the section shows it. */
export async function ownToday(store: BestieStore, photos: PhotoStore, user: { id: string }, now: Date): Promise<JournalEntry[]> {
  const rows = await store.ownActivities(user.id, { since: dubaiDate(now) })
  return Promise.all(rows.reverse().map((o) => ownEntry(o, photos)))
}

/** She takes one back, the same Dubai day. Its photo goes now. */
export async function undoOwn(store: BestieStore, photos: PhotoStore, user: { id: string }, id: string, now: Date): Promise<UndoOwnOutcome> {
  const member = await store.getMember(user.id)
  if (!member) return { outcome: 'notJoined' }
  const o = await store.ownActivity(member.id, id)
  if (!o || o.day !== dubaiDate(now)) return { outcome: 'notFound' }
  // Already undone means the first try was cut short: finish it. The photo may still be there, and removing it twice is harmless.
  const gone = await store.undoOwn(member.id, id, now.toISOString())
  const path = gone ? gone.photoPath : o.photo_path
  if (path) await photos.remove(path)
  return { outcome: 'undone', progress: await settle(store, member.id, now) }
}

/** An optional photo: JPEG only, every metadata segment removed, private. As for a tick, at a path of its own. */
export async function addOwnPhoto(store: BestieStore, photos: PhotoStore, user: { id: string }, id: string, bytes: Uint8Array): Promise<PhotoOutcome> {
  const member = await store.getMember(user.id)
  if (!member) return { outcome: 'notJoined' }
  const o = await store.ownActivity(member.id, id)
  if (!o || o.undone_at) return { outcome: 'notFound' }
  if (bytes.length > MAX_PHOTO_BYTES) return { outcome: 'tooLarge' }
  const clean = stripJpegMetadata(bytes)
  if (!clean) return { outcome: 'notJpeg' }
  const path = `${member.id}/own-${o.id}.jpg`
  await photos.put(path, clean)
  if (!(await store.setOwnPhoto(member.id, o.id, path))) {
    await photos.remove(path)
    return { outcome: 'notFound' }
  }
  return { outcome: 'saved' }
}

/** She removes the photo herself, any day. */
export async function deleteOwnPhoto(store: BestieStore, photos: PhotoStore, user: { id: string }, id: string): Promise<PhotoOutcome> {
  const member = await store.getMember(user.id)
  if (!member) return { outcome: 'notJoined' }
  const o = await store.ownActivity(member.id, id)
  if (!o || o.undone_at || !o.photo_path) return { outcome: 'notFound' }
  await photos.remove(o.photo_path)
  await store.setOwnPhoto(member.id, o.id, null)
  return { outcome: 'deleted' }
}
