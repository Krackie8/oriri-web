/**
 * Building decision bodies from what she ticked and typed. Pure, so it runs under vitest.
 * - Prices and minutes go as numbers.
 * - Only changed values are sent; with no change, Edit sends a plain approve (a plain approve that
 *   carries a price would be logged as an edit by the server, so none is sent).
 * - A price pair is sent whole when either end changed: the route can't see the stored other end.
 */
import type {
  ActivityDecisionBody, CardActivity, EventDecisionBody, ListEvent, PlaceCard, PlaceDecisionBody, RejectReason,
} from '../../wellness/functionClient/admin'

export const LIMITS = { name: 200, area: 200, signal: 140, timeNote: 60, note: 280 }

export type PriceDraft = { min: string; max: string; mins: string }
export type PlaceDraft = { name: string; area: string; acts: Record<string, PriceDraft>; signals: Record<string, string> }
export type EventDraft = { title: string; timeNote: string; endsOn: string }
type Prices = Pick<CardActivity, 'priceMinAed' | 'priceMaxAed' | 'durationMin'>

export const priceDraftOf = (a: Prices): PriceDraft => ({
  min: String(a.priceMinAed), max: String(a.priceMaxAed), mins: a.durationMin === null ? '' : String(a.durationMin),
})

export function placeDraftOf(card: PlaceCard): PlaceDraft {
  return {
    name: card.name,
    area: card.areaText ?? '',
    acts: Object.fromEntries(pendingOf(card).map((a) => [a.itemId, priceDraftOf(a)])),
    signals: Object.fromEntries(card.signals.map((s) => [s.id, s.text])),
  }
}

export const eventDraftOf = (e: Pick<ListEvent, 'title' | 'timeNote' | 'endsOn'>): EventDraft => ({ title: e.title, timeNote: e.timeNote ?? '', endsOn: e.endsOn ?? '' })

/** A typed number, or null when the field is empty or not a number (left as it was). */
const num = (s: string): number | null => {
  const t = s.trim()
  if (t === '') return null
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

/** The changed price fields of one activity, as numbers. */
export function priceEdits(a: Prices, d: PriceDraft): { priceMinAed?: number; priceMaxAed?: number; durationMin?: number } {
  const out: { priceMinAed?: number; priceMaxAed?: number; durationMin?: number } = {}
  const min = num(d.min) ?? a.priceMinAed
  const max = num(d.max) ?? a.priceMaxAed
  if (min !== a.priceMinAed || max !== a.priceMaxAed) {
    out.priceMinAed = min
    out.priceMaxAed = max
  }
  const mins = num(d.mins)
  if (mins !== null && mins !== a.durationMin) out.durationMin = mins
  return out
}

export const pendingOf = (card: PlaceCard): CardActivity[] => card.activities.filter((a) => a.status === 'pending')

/** Approve a place with the ticked activities; with a draft, any changes go as edits. */
export function placeApproveBody(card: PlaceCard, ticked: ReadonlySet<string>, draft: PlaceDraft | null): PlaceDecisionBody {
  const activities: PlaceDecisionBody['activities'] = pendingOf(card).map((a) => {
    const fields = draft && ticked.has(a.itemId) ? priceEdits(a, draft.acts[a.itemId] ?? priceDraftOf(a)) : {}
    return { catalogueItemId: a.itemId, approve: ticked.has(a.itemId), ...fields }
  })
  const edits: NonNullable<PlaceDecisionBody['edits']> = {}
  if (draft) {
    const name = draft.name.trim()
    if (name !== card.name.trim()) edits.name = name
    const area = draft.area.trim()
    if (area !== (card.areaText ?? '').trim() && area !== '') edits.area = area
    const signals = card.signals
      .map((s) => ({ id: s.id, text: (draft.signals[s.id] ?? s.text).trim(), was: s.text }))
      .filter((s) => s.text !== s.was.trim())
      .map(({ id, text }) => ({ id, text }))
    if (signals.length) edits.signals = signals
  }
  const hasEdits = Object.keys(edits).length > 0
  if (!hasEdits && !activities.some((a) => Object.keys(a).length > 2)) return { decision: 'approved', activities }
  return hasEdits ? { decision: 'edited_approved', activities, edits } : { decision: 'edited_approved', activities }
}

export function activityApproveBody(a: Prices, draft: PriceDraft | null): ActivityDecisionBody {
  const edits = draft ? priceEdits(a, draft) : {}
  return Object.keys(edits).length ? { decision: 'edited_approved', edits } : { decision: 'approved' }
}

export function eventApproveBody(e: Pick<ListEvent, 'title' | 'timeNote' | 'endsOn'>, draft: EventDraft | null): EventDecisionBody {
  const edits: NonNullable<EventDecisionBody['edits']> = {}
  if (draft) {
    const title = draft.title.trim()
    if (title !== e.title.trim()) edits.title = title
    const timeNote = draft.timeNote.trim()
    if (timeNote !== (e.timeNote ?? '').trim() && timeNote !== '') edits.timeNote = timeNote
    if (draft.endsOn !== (e.endsOn ?? '') && draft.endsOn !== '') edits.endsOn = draft.endsOn
  }
  return Object.keys(edits).length ? { decision: 'edited_approved', edits } : { decision: 'approved' }
}

export function rejectBody(reason: RejectReason, note: string): { decision: 'rejected'; reason: RejectReason; note?: string } {
  const n = note.trim()
  return n ? { decision: 'rejected', reason, note: n } : { decision: 'rejected', reason }
}

/* ── Which field a route's words belong under (the words are the route's, in catalogue.ts) ── */
const PRICE_WORDS = ['Check the prices', 'Prices are in AED']
const NAME_WORDS = 'Give it a name.'
const TOO_LONG = "That's longer than it can be."
const isPriceProblem = (p: string) => PRICE_WORDS.some((w) => p.startsWith(w))

/** The field key a place edit's problem goes under: 'name', 'area', 'act:<id>', 'signal:<id>' or 'form'. */
export function placeProblemField(problem: string, card: PlaceCard, ticked: ReadonlySet<string>, draft: PlaceDraft): string {
  if (problem === NAME_WORDS) return 'name'
  if (isPriceProblem(problem)) {
    const acts = pendingOf(card).filter((a) => ticked.has(a.itemId))
    const editsOf = (a: CardActivity) => priceEdits(a, draft.acts[a.itemId] ?? priceDraftOf(a))
    const bad =
      acts.find((a) => {
        const e = editsOf(a)
        const min = e.priceMinAed ?? a.priceMinAed
        const max = e.priceMaxAed ?? a.priceMaxAed
        return min > max || min < 0 || max > 5000
      }) ?? acts.find((a) => Object.keys(editsOf(a)).length > 0)
    return bad ? `act:${bad.itemId}` : 'form'
  }
  if (problem === TOO_LONG) {
    if (draft.name.trim().length > LIMITS.name) return 'name'
    if (draft.area.trim().length > LIMITS.area) return 'area'
    const s = card.signals.find((x) => (draft.signals[x.id] ?? '').trim().length > LIMITS.signal)
    if (s) return `signal:${s.id}`
  }
  return 'form'
}

/** The field an activity edit's problem goes under: 'price' or 'form'. */
export function activityProblemField(problem: string): string {
  return isPriceProblem(problem) ? 'price' : 'form'
}

/** The field an event edit's problem goes under: 'title', 'timeNote' or 'form'. */
export function eventProblemField(problem: string, draft: EventDraft): string {
  if (problem === NAME_WORDS) return 'title'
  if (problem === TOO_LONG) {
    if (draft.timeNote.trim().length > LIMITS.timeNote) return 'timeNote'
    if (draft.title.trim().length > LIMITS.name) return 'title'
  }
  return 'form'
}
