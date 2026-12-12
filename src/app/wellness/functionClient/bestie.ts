/**
 * Bestie (GLOSSARY.md): her Check-in in, her Day plan out. Bestie fits and records the plan in
 * the edge function (ADR-0002); a Member's browser only sends the Check-in and shows the plan.
 * A signed-out visitor never reaches this: her plan is built in the browser (ADR-0003).
 */
import type { Core } from './core'
import type { FunctionError, Result } from './types'

export type Energy = 'low' | 'steady' | 'high'
export type Goal = 'recharge' | 'focus' | 'glow' | 'connect' | 'unwind'
export type Pillar = 'move' | 'meal' | 'mindset' | 'meet_up'

export interface CheckInInput {
  energy: Energy
  minutes: number
  budgetAed: number
  goal: Goal | null
  /** One of the Check-in's areas; her Home area when left out. */
  area?: string
}

export interface Suggestion {
  id: string
  /** The engine option it comes from: the browser looks up its place and links by this. */
  slug: string
  title: string
  pillars: Pillar[]
  minutes: number
  costAed: number
  light: boolean
  outdoor: boolean
  energyFit: Energy[]
  why: string
  /** Something Bestie has never suggested to her before. */
  newForYou: boolean
  /** When she can tick it off: once its duration could have passed since she was shown it (#72). */
  readyAt?: string
  /** Her Completion of it, or null. */
  /** `reflection`: her thought, when she wrote one (DEC-052). A function from before DEC-052 does not send it. */
  done?: { completionId: string; at: string; reflection?: string | null } | null
}

/** One of up to three things she could swap to: a Catalogue item, not yet a Suggestion. */
export interface SwapOption {
  catalogueItemId: string
  slug: string
  title: string
  pillars: Pillar[]
  minutes: number
  costAed: number
  light: boolean
  outdoor: boolean
  why: string
}

export interface DayPlan {
  id: string
  date: string
  engineVersion: string
  checkIn: { energy: Energy; minutes: number; budgetAed: number; goal: Goal | null; area: string }
  suggestions: Suggestion[]
}

export type CheckInOutcome =
  | { outcome: 'planned'; plan: DayPlan }
  | { outcome: 'invalid'; message: string }
  | { outcome: 'notJoined' }
  | { outcome: 'signedOut' }

export type OptionsOutcome = { outcome: 'options'; options: SwapOption[] } | { outcome: 'gone' } | { outcome: 'notJoined' } | { outcome: 'signedOut' }
/** `gone`: the Suggestion is no longer open in today's plan. `notOffered`: the pick is not among her choices any more. */
export type ChangeOutcome =
  | { outcome: 'planned'; plan: DayPlan }
  | { outcome: 'gone' }
  | { outcome: 'notOffered' }
  | { outcome: 'notJoined' }
  | { outcome: 'signedOut' }

/** Why a Completion was refused (#72). The message is Bestie's, gentle, and never accuses. */
export type RefusalReason = 'tooSoon' | 'reflectionNeeded' | 'reflectionTooLong' | 'mealCapped' | 'reachOutCapped'
export type Tier = 'rising' | 'glowing' | 'radiant' | 'iconic'
/** A Status: shape and tier keys plus its (placeholder) display name. */
export interface StatusView { shape: string; tier: Tier; name: string }
/** What a Completion or undo did to her Levels and Status (#73). */
export interface Progress {
  levelUps: { pillar: Pillar; level: number }[]
  moment: StatusView | null
}
const NO_PROGRESS: Progress = { levelUps: [], moment: null }
export type PillarNumbers = Record<Pillar, number>
/** Her Profile: private to her (DEC-003). */
export interface Profile {
  levels: PillarNumbers
  /** Her Levels 30 days ago: the chart's inner outline. */
  levels30: PillarNumbers
  points: PillarNumbers
  nextAt: Record<Pillar, number | null>
  status: StatusView
  moments: (StatusView & { at: string })[]
  /** Her Streak (#74). Optional: a function from before #74 does not send it. */
  streak?: StreakView
}
export type ProfileOutcome = { outcome: 'profile'; profile: Profile } | { outcome: 'notJoined' } | { outcome: 'signedOut' }

export type CompleteOutcome =
  | { outcome: 'planned'; plan: DayPlan; progress: Progress }
  | { outcome: 'refused'; reason: RefusalReason; message: string; readyAt?: string }
  | { outcome: 'gone' }
  | { outcome: 'notJoined' }
  | { outcome: 'signedOut' }
export type UndoOutcome = { outcome: 'planned'; plan: DayPlan; progress: Progress } | { outcome: 'gone' } | { outcome: 'notJoined' } | { outcome: 'signedOut' }
export type PhotoOutcome = { outcome: 'saved' } | { outcome: 'deleted' } | { outcome: 'refused'; message: string } | { outcome: 'gone' } | { outcome: 'notJoined' } | { outcome: 'signedOut' }

/** Her Streak (#74, DEC-013): days with a Completion, one free rest day a week. Never affects Levels. */
export interface StreakView {
  count: number
  todayDone: boolean
  restUsedThisWeek: boolean
  restDayYesterday: boolean
}
/** Morning with Bestie (#74): a line in Ren's voice, the sky, this week's Meet up and her Streak. */
export interface MorningCard {
  /** `by` is 'ren' only for a line Ren wrote or approved; a drafted line shows unsigned. */
  line: { text: string; by: 'ren' | 'bestie' } | null
  sky: { sunset: string; hot: boolean; hint: string }
  meetUp: { title: string; date: string; time: string | null; location: string | null; url: string | null } | null
  streak: StreakView
}
export type MorningOutcome = { outcome: 'morning'; card: MorningCard } | { outcome: 'notJoined' } | { outcome: 'signedOut' }

/** One Completion in her Journal. */
export interface JournalEntry {
  completionId: string
  title: string
  pillars: Pillar[]
  reflection: string | null
  completedAt: string
  /** A short-lived private link, or null. */
  photoUrl: string | null
}
export type JournalOutcome = { outcome: 'entries'; entries: JournalEntry[]; /** There is more before these. */ earlier: boolean } | { outcome: 'signedOut' }

/** What she sends from "Know a good spot?": the place's own website, its area and what it is for. */
export interface SuggestInput { name: string; website: string; area: string; pillar: Pillar }
/** `thanks` covers a new place and one Ren may already have, so she never learns what is queued. */
export type SuggestOutcome =
  | { outcome: 'thanks' }
  | { outcome: 'tooMany'; message: string }
  | { outcome: 'invalid'; message: string }
  | { outcome: 'signedOut' }

export type TodayOutcome = { outcome: 'planned'; plan: DayPlan } | { outcome: 'none' } | { outcome: 'signedOut' }

export function createBestie(core: Core) {
  return {
    async checkIn(input: CheckInInput): Promise<Result<CheckInOutcome>> {
      const r = await core.request<{ plan: DayPlan }>('POST', '/bestie/check-in', { body: input })
      if (r.ok) return { ok: true, data: { outcome: 'planned', plan: r.data.plan } }
      if (r.error.status === 401) return { ok: true, data: { outcome: 'signedOut' } }
      if (r.error.status === 409) return { ok: true, data: { outcome: 'notJoined' } }
      if (r.error.status === 400) return { ok: true, data: { outcome: 'invalid', message: r.error.message } }
      return r
    },

    async today(): Promise<Result<TodayOutcome>> {
      const r = await core.request<{ plan: DayPlan | null }>('GET', '/bestie/plan/today')
      if (r.ok) return { ok: true, data: r.data.plan ? { outcome: 'planned', plan: r.data.plan } : { outcome: 'none' } }
      if (r.error.status === 401) return { ok: true, data: { outcome: 'signedOut' } }
      return r
    },

    /** Up to three things she could do instead (#71). Looking records nothing. */
    async options(suggestionId: string): Promise<Result<OptionsOutcome>> {
      const r = await core.request<{ options: SwapOption[] }>('GET', `/bestie/suggestions/${encodeURIComponent(suggestionId)}/options`)
      if (r.ok) return { ok: true, data: { outcome: 'options', options: r.data.options } }
      return changeError(r)
    },

    /** She picked one: the old Suggestion is swapped, the ones she passed on are recorded too. */
    async swap(suggestionId: string, catalogueItemId: string): Promise<Result<ChangeOutcome>> {
      const r = await core.request<{ plan: DayPlan }>('POST', `/bestie/suggestions/${encodeURIComponent(suggestionId)}/swap`, { body: { catalogueItemId } })
      if (r.ok) return { ok: true, data: { outcome: 'planned', plan: r.data.plan } }
      if (r.error.status === 400) return { ok: true, data: { outcome: 'notOffered' } }
      return changeError(r)
    },

    async skip(suggestionId: string): Promise<Result<ChangeOutcome>> {
      const r = await core.request<{ plan: DayPlan }>('POST', `/bestie/suggestions/${encodeURIComponent(suggestionId)}/skip`)
      if (r.ok) return { ok: true, data: { outcome: 'planned', plan: r.data.plan } }
      return changeError(r)
    },

    /** She ticks a Suggestion off (#72). A Mindset may carry her thought, which earns its points (DEC-052). */
    async complete(suggestionId: string, reflection?: string): Promise<Result<CompleteOutcome>> {
      const r = await core.request<{ plan: DayPlan; progress?: Progress }>('POST', `/bestie/suggestions/${encodeURIComponent(suggestionId)}/complete`,
        { body: reflection === undefined ? {} : { reflection } })
      if (r.ok) return { ok: true, data: { outcome: 'planned', plan: r.data.plan, progress: r.data.progress ?? NO_PROGRESS } }
      const d = (r.error.details ?? {}) as { reason?: RefusalReason; readyAt?: string }
      if ((r.error.status === 400 || r.error.status === 409) && d.reason) {
        return { ok: true, data: { outcome: 'refused', reason: d.reason, message: r.error.message, ...(d.readyAt ? { readyAt: d.readyAt } : {}) } }
      }
      return changeError(r)
    },

    /** Her thought on a Mindset she ticked today without one (DEC-052). It earns that Mindset's points. */
    async reflect(completionId: string, reflection: string): Promise<Result<CompleteOutcome>> {
      const r = await core.request<{ plan: DayPlan; progress?: Progress }>('POST', `/bestie/completions/${encodeURIComponent(completionId)}/reflection`, { body: { reflection } })
      if (r.ok) return { ok: true, data: { outcome: 'planned', plan: r.data.plan, progress: r.data.progress ?? NO_PROGRESS } }
      const d = (r.error.details ?? {}) as { reason?: RefusalReason }
      if (r.error.status === 400 && d.reason) return { ok: true, data: { outcome: 'refused', reason: d.reason, message: r.error.message } }
      return changeError(r)
    },

    /** She undoes a mis-tap, the same day. */
    async undo(completionId: string): Promise<Result<UndoOutcome>> {
      const r = await core.request<{ plan: DayPlan; progress?: Progress }>('POST', `/bestie/completions/${encodeURIComponent(completionId)}/undo`)
      if (r.ok) return { ok: true, data: { outcome: 'planned', plan: r.data.plan, progress: r.data.progress ?? NO_PROGRESS } }
      return changeError(r)
    },

    /** An optional photo, already redrawn as a JPEG in the browser; the server strips its metadata too. */
    async addPhoto(completionId: string, jpeg: Blob): Promise<Result<PhotoOutcome>> {
      const r = await core.request('POST', `/bestie/completions/${encodeURIComponent(completionId)}/photo`, { blob: jpeg })
      if (r.ok) return { ok: true, data: { outcome: 'saved' } }
      if (r.error.status === 413 || r.error.status === 415) return { ok: true, data: { outcome: 'refused', message: r.error.message } }
      return changeError(r)
    },

    async deletePhoto(completionId: string): Promise<Result<PhotoOutcome>> {
      const r = await core.request('DELETE', `/bestie/completions/${encodeURIComponent(completionId)}/photo`)
      if (r.ok) return { ok: true, data: { outcome: 'deleted' } }
      return changeError(r)
    },

    /** Her last 30 days of Completions, newest first; with `before`, the next page of older ones. */
    async journal(before?: string): Promise<Result<JournalOutcome>> {
      const r = await core.request<{ entries: JournalEntry[]; earlier?: boolean }>('GET', `/bestie/journal${before ? `?before=${encodeURIComponent(before)}` : ''}`)
      if (r.ok) return { ok: true, data: { outcome: 'entries', entries: r.data.entries, earlier: r.data.earlier ?? false } }
      if (r.error.status === 401) return { ok: true, data: { outcome: 'signedOut' } }
      return r
    },

    /** Her morning card (#74). */
    async morning(): Promise<Result<MorningOutcome>> {
      const r = await core.request<{ card: MorningCard }>('GET', '/bestie/morning')
      if (r.ok) return { ok: true, data: { outcome: 'morning', card: r.data.card } }
      if (r.error.status === 401) return { ok: true, data: { outcome: 'signedOut' } }
      if (r.error.status === 409) return { ok: true, data: { outcome: 'notJoined' } }
      return r
    },

    /** "Know a good spot?": a place for Ren's queue. Three a day. */
    async suggest(input: SuggestInput): Promise<Result<SuggestOutcome>> {
      const r = await core.request('POST', '/bestie/suggest', { body: input })
      if (r.ok) return { ok: true, data: { outcome: 'thanks' } }
      if (r.error.status === 401) return { ok: true, data: { outcome: 'signedOut' } }
      if (r.error.status === 429) return { ok: true, data: { outcome: 'tooMany', message: r.error.message } }
      if (r.error.status === 400) return { ok: true, data: { outcome: 'invalid', message: r.error.message } }
      return r
    },

    /** Her Levels, Status and moments (#73). */
    async profile(): Promise<Result<ProfileOutcome>> {
      const r = await core.request<{ profile: Profile }>('GET', '/bestie/profile')
      if (r.ok) return { ok: true, data: { outcome: 'profile', profile: r.data.profile } }
      if (r.error.status === 401) return { ok: true, data: { outcome: 'signedOut' } }
      if (r.error.status === 409) return { ok: true, data: { outcome: 'notJoined' } }
      return r
    },
  }
}

/** The outcomes a swap, skip or options call shares; anything else stays an error. */
function changeError(r: { ok: false; error: FunctionError }) {
  if (r.error.status === 401) return { ok: true as const, data: { outcome: 'signedOut' as const } }
  if (r.error.status === 404) return { ok: true as const, data: { outcome: 'gone' as const } }
  if (r.error.status === 409) return { ok: true as const, data: { outcome: 'notJoined' as const } }
  return r
}
