/**
 * The finds waiting on the Catalogue review list, in the order she works through them:
 * places, then activities at approved places, then events, then held content; oldest first in each
 * (the server's order). Pure, so it runs under vitest.
 */
import type { ListActivity, ListContent, ListEvent, ListPlace, ReviewList } from '../../wellness/functionClient/admin'
import type { GroupKey } from '../catalogueView'

export type Find =
  | { kind: 'place'; row: ListPlace }
  | { kind: 'activity'; row: ListActivity }
  | { kind: 'event'; row: ListEvent }
  | { kind: 'content'; row: ListContent }

export const GROUP_ORDER: GroupKey[] = ['places', 'activities', 'events', 'content']

export function findsOf(list: Pick<ReviewList, 'places' | 'activities' | 'events' | 'content'>): Find[] {
  return [
    ...list.places.map((row) => ({ kind: 'place', row }) as const),
    ...list.activities.map((row) => ({ kind: 'activity', row }) as const),
    ...list.events.map((row) => ({ kind: 'event', row }) as const),
    ...list.content.map((row) => ({ kind: 'content', row }) as const),
  ]
}

export function keyOf(f: Find): string {
  switch (f.kind) {
    case 'place': return `place:${f.row.id}`
    case 'activity': return `activity:${f.row.placeId}:${f.row.itemId}`
    case 'event': return `event:${f.row.id}`
    case 'content': return `content:${f.row.id}`
  }
}

export function groupOf(f: Find): GroupKey {
  return f.kind === 'place' ? 'places' : f.kind === 'activity' ? 'activities' : f.kind === 'event' ? 'events' : 'content'
}

export function nameOf(f: Find): string {
  return f.kind === 'place' ? f.row.name : f.row.title
}

/** Where a find sits within its group in `finds`; index -1 when it isn't there. */
export function positionOf(f: Find, finds: Find[]): { index: number; count: number } {
  const group = finds.filter((x) => groupOf(x) === groupOf(f))
  return { index: group.findIndex((x) => keyOf(x) === keyOf(f)), count: group.length }
}

/**
 * The find to open after `current` was decided: the next one after it in the same group that is still
 * waiting, else the first waiting find of a later group, else null (back to the list).
 * `before` is the order she was looking at; `after` is the list as the server now has it.
 */
export function nextFind(current: Find, before: Find[], after: Find[]): Find | null {
  const waiting = new Map(after.map((f) => [keyOf(f), f]))
  const at = before.findIndex((f) => keyOf(f) === keyOf(current))
  const group = groupOf(current)
  if (at >= 0) {
    for (const f of before.slice(at + 1)) {
      if (groupOf(f) !== group) break
      const still = waiting.get(keyOf(f))
      if (still) return still
    }
  }
  const later = GROUP_ORDER.slice(GROUP_ORDER.indexOf(group) + 1)
  return after.find((f) => later.includes(groupOf(f))) ?? null
}
