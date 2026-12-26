/**
 * Admin: the team-only sign-in link, "who am I" and the Overview numbers.
 * Overview mirrors supabase/functions/admin/overview.ts; MemberListItem and MemberDetail
 * mirror members.ts; TeamMember and TeamChange mirror team.ts; the Event types mirror events.ts
 * (src cannot import Deno code).
 */
import type { Core } from './core'
import type { FunctionError, Result } from './types'

export interface Overview {
  visits: { week: number; weekBefore: number; month: number; monthBefore: number }
  members: { total: number; week: number; month: number }
  activeWeek: number
  activeToday: number
  leads: number
  paying: null
  ringsToday: { light: number; full: number; big: number }
  /** Members who joined in the last 30 days. */
  firstBreath: { offered: number; done: number }
  /** launch is the Dubai date (YYYY-MM-DD) the game goes live. */
  returning: { launch: string; before: Cohort; after: Cohort }
  /** Hours with Bestie since the launch (Admin-only): total minutes over Members, and Members with 600+ minutes. */
  hours: { totalMinutes: number; members10h: number }
}

/** day2 and day7 count only Members inside day2Base (joined 1+ days ago) and day7Base (joined 7+ days ago). */
export interface Cohort { joined: number; day2: number; day2Base: number; day7: number; day7Base: number }

export type MemberTag = 'team' | 'test'

export interface MemberListItem {
  id: string
  name: string | null
  email: string
  joined: string
  lastSeen: string | null
  lastCheckIn: string | null
  checkInDaysWeek: number
  tags: MemberTag[]
}

export const CONSENT_PURPOSES = ['terms', 'location', 'wellness_signals', 'personalisation', 'push', 'marketing'] as const

export interface MemberDetail {
  name: string | null
  email: string
  tags: MemberTag[]
  account: { joined: string; emailConfirmed: boolean; lastSignIn: string | null; signsInWith: string[]; blocked: boolean }
  profile: { area: string | null; instagram: string | null; adultConfirmed: boolean }
  consents: Record<(typeof CONSENT_PURPOSES)[number], boolean | null>
  /** `photosReported` is really her quietly flagged Completions: 3 or more ticked too fast to have done them all. */
  bestie: { checkIns: number; lastCheckIn: string | null; done: number; streak: number; status: string; photosReported: number }
  membership: string
}

export interface TeamMember { userId: string; name: string | null; email: string; since: string; lastSignIn: string | null; isYou: boolean }
export interface TeamChange { who: string; action: 'add' | 'remove'; whom: string; at: string }

export type TeamProblem = 'reauth' | 'invalid' | 'self' | 'last' | 'other'

/** Reads the server's Team error ({ error: 'reauth' | 'invalid' | 'self' | 'last' }); anything else (Forbidden, 404, 500, no reply) is 'other'. */
export function teamProblem(e: FunctionError): TeamProblem {
  const code = (e.details as { error?: unknown } | null | undefined)?.error
  return code === 'reauth' || code === 'invalid' || code === 'self' || code === 'last' ? code : 'other'
}

export type EventKind = 'moment' | 'event'
export const EVENT_CATEGORIES = ['Movement', 'Mind', 'Food', 'Beauty', 'Workshop', 'Pop-up', 'Community'] as const

export interface StoredEvent {
  id: string
  title: string
  date: string
  startTime?: string
  location?: string
  description?: string
  link?: string
  pinned: boolean
  createdAt: string
  updatedAt: string
  type?: 'upcoming' | 'recap'
  photos?: string[]
  category?: string
  image?: string
  partner?: string
}
export type EventFields = Partial<Omit<StoredEvent, 'id' | 'createdAt' | 'updatedAt'>>

export interface EventListItem extends StoredEvent {
  kind: EventKind
  bookings: number
  spots: number
  newBookings: number
  inMeetUp: boolean
}
export interface EventsList {
  upcoming: EventListItem[]
  past: EventListItem[]
  tile: { comingUp: number; bookings: number; fresh: boolean }
}
export interface Booking { ref: string; name: string; email: string; phone: string; guests: number; bookedAt: string }

export type EventProblem = { kind: 'invalid'; problem: string } | { kind: 'stale' } | { kind: 'other' }

/** Reads the server's Events error: 400 { error: 'invalid', problem }, 409 { error: 'stale' }; anything else is 'other'. */
export function eventProblem(e: FunctionError): EventProblem {
  const d = e.details as { error?: unknown; problem?: unknown } | null | undefined
  if (d?.error === 'invalid' && typeof d.problem === 'string') return { kind: 'invalid', problem: d.problem }
  if (d?.error === 'stale') return { kind: 'stale' }
  return { kind: 'other' }
}

/* ── Catalogue review (#100 piece 4): mirrors of supabase/functions/admin catalogueRead.ts, placesLive.ts and catalogue.ts ── */
export type RejectReason = 'not_women_friendly' | 'doesnt_feel_right' | 'too_far' | 'wrong_price' | 'closed' | 'duplicate' | 'not_a_fit' | 'other'
export type Decision = 'approved' | 'edited_approved' | 'rejected'

export type ReviewRun = { id: string; startedAt: string }
export type ListPlace = { id: string; name: string; areaText: string | null; short: string | null; km: number | null; activities: string[]; foundAt: string; runId: string | null; suggestedByMember: boolean }
export type ListActivity = { placeId: string; itemId: string; placeName: string; title: string; priceMinAed: number; priceMaxAed: number; durationMin: number | null; foundAt: string; runId: string | null }
export type ListEvent = { id: string; title: string; timeNote: string | null; endsOn: string | null; sourceUrl: string | null; placeId: string | null; placeName: string | null; foundAt: string; runId: string | null }
export type ListContent = { id: string; title: string; kind: 'Video' | 'Podcast' | 'Recipe' | 'Other'; url: string; heldBecause: string | null; foundAt: string }
export type ReviewList = { total: number; places: ListPlace[]; activities: ListActivity[]; events: ListEvent[]; content: ListContent[]; runs: ReviewRun[] }
export type CardActivity = { itemId: string; title: string; status: 'pending' | 'approved' | 'rejected'; priceMinAed: number; priceMaxAed: number; durationMin: number | null; priceSource: string | null }
export type PlaceCard = { id: string; name: string; status: string; source: string; areaText: string | null; website: string | null; listingUrl: string | null; openingHours: unknown; position: { lat: number; lng: number } | null; nearest: { area: string; short: string; km: number } | null; activities: CardActivity[]; signals: { id: string; kind: string; text: string; evidenceUrl: string }[] }
/** `stoppedByError`: the run recorded an error. A failed run without one finished but read no source. */
export type LatestRun = { id: string; status: 'running' | 'done' | 'failed' | 'undone'; startedAt: string; finishedAt: string | null; counts: unknown; sources: unknown; waitingNow: number; changesNow: number; undoneAt: string | null; stoppedByError?: boolean }

export type LiveReview = { text: string; author: string; when: string; mentions: boolean }
export type Live =
  | { state: 'paused'; until: string }
  | { state: 'live'; photosPaused: boolean; mapPaused: boolean; photos: { url: string; by: string[] }[]; reviews: LiveReview[]; mapImage: string | null; listingUrl: string | null }
  | { state: 'notConnected' }
  | { state: 'unavailable' }
  | { state: 'notOnGoogle' }

export interface PlaceDecisionBody { decision: Decision; reason?: RejectReason; note?: string
  activities: { catalogueItemId: string; approve: boolean; priceMinAed?: number; priceMaxAed?: number; durationMin?: number }[]
  edits?: { name?: string; area?: string; signals?: { id: string; text: string }[] } }
export interface ActivityDecisionBody { decision: Decision; reason?: RejectReason; note?: string
  edits?: { priceMinAed?: number; priceMaxAed?: number; durationMin?: number } }
export interface EventDecisionBody { decision: Decision; reason?: RejectReason; note?: string
  edits?: { title?: string; timeNote?: string; endsOn?: string } }
export interface ContentDecisionBody { decision: 'released' | 'removed'; note?: string }
export interface UndoResult { result: 'undone' | 'alreadyUndone' | 'stillRunning' | 'notFound'
  rejected: number; restored: number; skipped: { changeId: number; field: string }[]; held?: number }
export type UndoTarget = 'place' | 'place_activity' | 'event' | 'content'
export interface UndoIds { placeId?: string; itemId?: string; contentId?: string }

/* -- Ren's intake and the trusted lane: mirrors of supabase/functions/admin catalogueIntake.ts -- */
/** A cell with fewer than 5 distinct Members arrives with every number null. */
export type DemandRow = { weekStart: string; activity: string; area: string; shown: number | null; taps: number | null; went: number | null; members: number | null }
export type StalePrice = { placeId: string; placeName: string; activity: string; priceCheckedAt: string | null; days: number | null }
export type IntakeAnswer = 'queued' | 'duplicate'
export type RemoveAnswer = 'removed' | 'notApproved' | 'notTrusted'
export type TrustedPlace = { placeId: string; name: string; area: string | null; slug: string; priceMinAed: number; priceMaxAed: number; approvedAt: string }
export type IntakeCount = { route: string; state: string; n: number }
export type IntakeRecent = { intakeId: string; route: string; name: string | null; website: string | null; state: string; outcome: string | null; createdAt: string }
export type IntakeQueue = { counts: IntakeCount[]; recent: IntakeRecent[] }
export type SlugSwitch = { slug: string; title: string | null; on: boolean; removed30d: number; trusted30d: number }

/* -- Ideas from Members: mirrors of supabase/functions/admin activityIdeas.ts. Totals only. -- */
export type IdeaDecision = 'use' | 'no'
export type Idea = { activity: string; pillar: string; phrase: string; times: number; withSomeone: number; areas: { area: string; times: number }[]; decision: IdeaDecision | null }
export type Ideas = { ideas: Idea[]; missed: number; entries: number }

/** The server's own words for a failed catalogue call ({ problem }); null when there were none. */
export function catalogueProblem(e: FunctionError): string | null {
  const p = (e.details as { problem?: unknown } | null | undefined)?.problem
  return typeof p === 'string' ? p : null
}

export interface AdminMe {
  isAdmin: boolean
  firstName: string | null
}

export function createAdmin(core: Core) {
  return {
    async requestLink(email: string): Promise<Result<void>> {
      const r = await core.request('POST', '/sign-in-link', { body: { email } })
      return r.ok ? { ok: true, data: undefined } : r
    },

    async me(): Promise<Result<AdminMe>> {
      const r = await core.request<{ data: AdminMe }>('GET', '/me')
      return r.ok ? { ok: true, data: r.data.data } : r
    },

    async overview(): Promise<Result<Overview>> {
      const r = await core.request<{ data: Overview }>('GET', '/overview')
      return r.ok ? { ok: true, data: r.data.data } : r
    },

    async members(q: string): Promise<Result<MemberListItem[]>> {
      const r = await core.request<{ data: MemberListItem[] }>('GET', `/members?q=${encodeURIComponent(q)}`)
      return r.ok ? { ok: true, data: r.data.data } : r
    },

    async member(id: string): Promise<Result<MemberDetail>> {
      const r = await core.request<{ data: MemberDetail }>('GET', `/members/${encodeURIComponent(id)}`)
      return r.ok ? { ok: true, data: r.data.data } : r
    },

    async team(): Promise<Result<{ members: TeamMember[]; changes: TeamChange[] }>> {
      const r = await core.request<{ data: { members: TeamMember[]; changes: TeamChange[] } }>('GET', '/team')
      return r.ok ? { ok: true, data: r.data.data } : r
    },

    async addToTeam(email: string): Promise<Result<'added' | 'already'>> {
      const r = await core.request<{ data: { result: 'added' | 'already' } }>('POST', '/team', { body: { email } })
      return r.ok ? { ok: true, data: r.data.data.result } : r
    },

    async removeFromTeam(userId: string): Promise<Result<'removed'>> {
      const r = await core.request<{ data: { result: 'removed' } }>('DELETE', `/team/${encodeURIComponent(userId)}`)
      return r.ok ? { ok: true, data: r.data.data.result } : r
    },

    async events(opts: { seen?: boolean } = {}): Promise<Result<EventsList>> {
      const r = await core.request<{ data: EventsList }>('GET', opts.seen ? '/events?seen=1' : '/events')
      return r.ok ? { ok: true, data: r.data.data } : r
    },

    async createEvent(kind: EventKind, fields: EventFields): Promise<Result<StoredEvent>> {
      const r = await core.request<{ data: StoredEvent }>('POST', '/events', { body: { kind, ...fields } })
      return r.ok ? { ok: true, data: r.data.data } : r
    },

    async updateEvent(kind: EventKind, id: string, updatedAt: string, fields: EventFields): Promise<Result<StoredEvent>> {
      const r = await core.request<{ data: StoredEvent }>('PUT', `/events/${kind}/${encodeURIComponent(id)}`, { body: { updatedAt, ...fields } })
      return r.ok ? { ok: true, data: r.data.data } : r
    },

    async deleteEvent(kind: EventKind, id: string): Promise<Result<{ bookingsRemoved: number }>> {
      const r = await core.request<{ data: { bookingsRemoved: number } }>('DELETE', `/events/${kind}/${encodeURIComponent(id)}`)
      return r.ok ? { ok: true, data: r.data.data } : r
    },

    async bookings(kind: EventKind, id: string): Promise<Result<Booking[]>> {
      const r = await core.request<{ data: Booking[] }>('GET', `/events/${kind}/${encodeURIComponent(id)}/bookings`)
      return r.ok ? { ok: true, data: r.data.data } : r
    },

    async removeBooking(kind: EventKind, id: string, email: string): Promise<Result<void>> {
      const r = await core.request('DELETE', `/events/${kind}/${encodeURIComponent(id)}/bookings/${encodeURIComponent(email)}`)
      return r.ok ? { ok: true, data: undefined } : r
    },

    async catalogueReview(): Promise<Result<ReviewList>> {
      const r = await core.request<{ data: ReviewList }>('GET', '/catalogue/review')
      return r.ok ? { ok: true, data: r.data.data } : r
    },

    async placeDemand(weeks = 4): Promise<Result<DemandRow[]>> {
      const r = await core.request<{ data: DemandRow[] }>('GET', `/catalogue/demand?weeks=${encodeURIComponent(String(weeks))}`)
      return r.ok ? { ok: true, data: r.data.data } : r
    },

    async stalePrices(): Promise<Result<StalePrice[]>> {
      const r = await core.request<{ data: StalePrice[] }>('GET', '/catalogue/stale-prices')
      return r.ok ? { ok: true, data: r.data.data } : r
    },

    async placeCard(id: string): Promise<Result<PlaceCard>> {
      const r = await core.request<{ data: PlaceCard }>('GET', `/catalogue/places/${encodeURIComponent(id)}`)
      return r.ok ? { ok: true, data: r.data.data } : r
    },

    async placeLive(id: string): Promise<Result<Live>> {
      const r = await core.request<{ data: Live }>('GET', `/catalogue/places/${encodeURIComponent(id)}/live`)
      return r.ok ? { ok: true, data: r.data.data } : r
    },

    /** null data = the catalogue has never run. */
    async latestRun(): Promise<Result<LatestRun | null>> {
      const r = await core.request<{ data: LatestRun | null }>('GET', '/catalogue/runs/latest')
      return r.ok ? { ok: true, data: r.data.data } : r
    },

    async decidePlace(id: string, body: PlaceDecisionBody): Promise<Result<void>> {
      const r = await core.request('POST', `/catalogue/places/${encodeURIComponent(id)}/decision`, { body })
      return r.ok ? { ok: true, data: undefined } : r
    },

    async decideActivity(placeId: string, itemId: string, body: ActivityDecisionBody): Promise<Result<void>> {
      const r = await core.request('POST', `/catalogue/places/${encodeURIComponent(placeId)}/activities/${encodeURIComponent(itemId)}/decision`, { body })
      return r.ok ? { ok: true, data: undefined } : r
    },

    async decideEvent(id: string, body: EventDecisionBody): Promise<Result<void>> {
      const r = await core.request('POST', `/catalogue/events/${encodeURIComponent(id)}/decision`, { body })
      return r.ok ? { ok: true, data: undefined } : r
    },

    async decideContent(id: string, body: ContentDecisionBody): Promise<Result<void>> {
      const r = await core.request('POST', `/catalogue/content/${encodeURIComponent(id)}/decision`, { body })
      return r.ok ? { ok: true, data: undefined } : r
    },

    async undoRun(runId: string): Promise<Result<UndoResult>> {
      const r = await core.request<UndoResult>('POST', `/catalogue/runs/${encodeURIComponent(runId)}/undo`)
      return r.ok ? { ok: true, data: r.data } : r
    },

    /** Undoes one decision: a place, one activity of a place, an event or a piece of content. */
    async undoDecision(target: UndoTarget, ids: UndoIds): Promise<Result<void>> {
      const e = encodeURIComponent
      const path =
        target === 'place' ? `/catalogue/places/${e(ids.placeId ?? '')}/undo`
        : target === 'place_activity' ? `/catalogue/places/${e(ids.placeId ?? '')}/activities/${e(ids.itemId ?? '')}/undo`
        : target === 'event' ? `/catalogue/events/${e(ids.itemId ?? '')}/undo`
        : `/catalogue/content/${e(ids.contentId ?? '')}/undo`
      const r = await core.request('POST', path)
      return r.ok ? { ok: true, data: undefined } : r
    },

    /** What Members add themselves that Bestie does not suggest yet. */
    async activityIdeas(): Promise<Result<Ideas>> {
      const r = await core.request<{ data: Ideas }>('GET', '/catalogue/ideas')
      return r.ok ? { ok: true, data: r.data.data } : r
    },

    /** "Use it", "Not for Bestie", or null to take the decision back. */
    async decideIdea(activity: string, pillar: string, decision: IdeaDecision | null): Promise<Result<void>> {
      const r = await core.request('POST', `/catalogue/ideas/${encodeURIComponent(activity)}/${encodeURIComponent(pillar)}`, { body: { decision } })
      return r.ok ? { ok: true, data: undefined } : r
    },

    /** Ren pastes a venue's website; it is looked up the next morning. */
    async addIntake(body: { website: string; area: string; note: string }): Promise<Result<IntakeAnswer>> {
      const r = await core.request<{ result: IntakeAnswer }>('POST', '/catalogue/intake', { body })
      return r.ok ? { ok: true, data: r.data.result } : r
    },

    /** Places that went in without review in the last `days` days, newest first. */
    async trustedPlaces(days: number): Promise<Result<TrustedPlace[]>> {
      const r = await core.request<{ places: TrustedPlace[] }>('GET', `/catalogue/trusted?days=${encodeURIComponent(String(days))}`)
      return r.ok ? { ok: true, data: r.data.places } : r
    },

    /** Takes a trusted place out again, for one of the reject reasons. */
    async removeTrusted(placeId: string, reason: RejectReason, note: string): Promise<Result<RemoveAnswer>> {
      const r = await core.request<{ result: RemoveAnswer }>('POST', `/catalogue/places/${encodeURIComponent(placeId)}/remove`, { body: { reason, note } })
      return r.ok ? { ok: true, data: r.data.result } : r
    },

    async intakeQueue(): Promise<Result<IntakeQueue>> {
      const r = await core.request<IntakeQueue>('GET', '/catalogue/intake')
      return r.ok ? { ok: true, data: { counts: r.data.counts, recent: r.data.recent } } : r
    },

    async trustedSlugs(): Promise<Result<SlugSwitch[]>> {
      const r = await core.request<{ slugs: SlugSwitch[] }>('GET', '/catalogue/trusted-slugs')
      return r.ok ? { ok: true, data: r.data.slugs } : r
    },

    async setTrustedSlug(slug: string, on: boolean): Promise<Result<void>> {
      const r = await core.request('POST', `/catalogue/trusted-slugs/${encodeURIComponent(slug)}`, { body: { on } })
      return r.ok ? { ok: true, data: undefined } : r
    },

    async uploadPhoto(file: Blob): Promise<Result<string>> {
      const form = new FormData()
      form.append('file', file)
      const r = await core.request<{ data: { url: string } }>('POST', '/events/photo', { form })
      return r.ok ? { ok: true, data: r.data.data.url } : r
    },
  }
}

export const createAdminClient = createAdmin
export type AdminClient = ReturnType<typeof createAdmin>
