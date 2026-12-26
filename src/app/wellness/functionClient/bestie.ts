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
  /** The Pillars she picked, 1 to 4, in the order she tapped them. */
  focus: Pillar[]
  /** One of the Check-in's areas; her Home area when left out. */
  area?: string
  /** A visitor who already took or skipped the first minute: sent only when true, so it is not offered again. */
  sawFirstBreath?: boolean
}

/** The heart and the three faces; `skip` is "Not for me". */
export type Feel = 'loved' | 'ok' | 'skip'

/** One approved venue near her for a place Suggestion: no price, hours or rating (DEC-026). */
export interface SuggestedPlace { id: string; name: string; area: string | null; km: number; mapsUrl: string }

export interface Suggestion {
  id: string
  /** The engine option it comes from: the browser looks up its place and links by this. */
  slug: string
  title: string
  pillars: Pillar[]
  /** The Pillar its card sits under. Optional: a function from before the focus question does not send it. */
  pillar?: Pillar
  /** For one Pillar, where Bestie ranked it: 1 is Bestie's pick. Null for any other card. Optional, like `pillar`. */
  choiceRank?: number | null
  minutes: number
  costAed: number
  light: boolean
  outdoor: boolean
  energyFit: Energy[]
  why: string
  /** Something Bestie has never suggested to her before. */
  newForYou: boolean
  /** How it felt to her, or null. Optional: a function from before DEC-068 does not send it. */
  feel?: Feel | null
  /** Up to three venues near her, nearest first. Optional: a function from before the venue shortlist does not send it. */
  places?: SuggestedPlace[]
  /** 'nearby' or 'none' for a place activity; null for anything else. */
  placeScope?: 'nearby' | 'none' | null
  /** Round-trip travel minutes, 0 when none. */
  travelMin?: number
  /** A map search to use when no venue is shown. */
  searchUrl?: string | null
  /** Her card offers an optional thought, for her Journal. Optional, like `pillar`. */
  needsReflection?: boolean
  /** Her Completion of it, or null. */
  /** `reflection`: her thought, when she wrote one (DEC-052). A function from before DEC-052 does not send it. */
  done?: { completionId: string; at: string; reflection?: string | null; went?: string | null } | null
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

/** How well a day went: by the minutes she completed that Dubai day. */
export type Grade = 'light' | 'full' | 'big'
/** Today's ring as the server works it out; the browser only draws it. `grade` is null until she completes something. */
export interface RingState { closed: boolean; grade: Grade | null }
export interface BadgeView { key: string; name: string; line: string; earnedAt: string }
/** What a Completion, undo or skip did to her game: the ring now, and any badges just earned. */
export interface GameProgress { ring: RingState; newBadges: BadgeView[] }

export interface DayPlan {
  id: string
  date: string
  engineVersion: string
  checkIn: { energy: Energy; minutes: number; budgetAed: number; goal: Goal | null; /** Null, or missing from an older function, for a Check-in without one. */ focus?: Pillar[] | null; area: string }
  suggestions: Suggestion[]
  /** The other recommendations for her one Pillar, best first: hers to do as well. Optional, like `note`: an older function sends neither. */
  choices?: Suggestion[]
  /** Why a Pillar she picked has no card, or null. */
  note?: string | null
  /** Optional: a function from before the daily game does not send it. */
  ring?: RingState
}

export type CheckInOutcome =
  | { outcome: 'planned'; plan: DayPlan; /** Her first minute with Bestie has not been offered yet. */ offerFirstBreath?: boolean }
  | { outcome: 'invalid'; message: string }
  | { outcome: 'notJoined' }
  | { outcome: 'signedOut' }

export type OptionsOutcome = { outcome: 'options'; options: SwapOption[] } | { outcome: 'gone' } | { outcome: 'notJoined' } | { outcome: 'signedOut' }
/** `gone`: the Suggestion is no longer open in today's plan. `notOffered`: what she would swap to is not offered any more. */
export type ChangeOutcome =
  | { outcome: 'planned'; plan: DayPlan; game?: GameProgress }
  | { outcome: 'gone' }
  | { outcome: 'notOffered' }
  | { outcome: 'notJoined' }
  | { outcome: 'signedOut' }

/** Why a Completion was refused (#72). The message is Bestie's, gentle, and never accuses. */
export type RefusalReason = 'tooSoon' | 'notStarted' | 'reflectionNeeded' | 'reflectionTooLong' | 'mealCapped' | 'reachOutCapped'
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
/** A route to her next Status tier: `pillars` must reach `level`; no Pillars and a null level is the all-round route. */
export interface NextTier { tier: 'glowing' | 'radiant' | 'iconic'; pillars: Pillar[]; level: number | null; levelsToGo: number }

/** Her Profile: private to her (DEC-003). */
export interface Profile {
  /** Her nearest route to the next tier; null at Iconic, missing from an older function. */
  nextTier?: NextTier | null
  levels: PillarNumbers
  /** Her Levels 30 days ago: the chart's inner outline. */
  levels30: PillarNumbers
  points: PillarNumbers
  nextAt: Record<Pillar, number | null>
  status: StatusView
  moments: (StatusView & { at: string })[]
  /** Her Streak (#74). Optional: a function from before #74 does not send it. */
  streak?: StreakView
  /** Her badges, newest first. Optional: a function from before the daily game does not send it. */
  badges?: BadgeView[]
  /** A short-lived link to her profile picture, or null. */
  photoUrl?: string | null
  /** What Bestie calls her, or null. Optional: a function from before 12-19 does not send it. */
  firstName?: string | null
  /** Days she closed her ring at Full or Big. Optional, like firstName. */
  fullDays?: number
}
export type ProfileOutcome = { outcome: 'profile'; profile: Profile } | { outcome: 'notJoined' } | { outcome: 'signedOut' }

export type CompleteOutcome =
  | { outcome: 'planned'; plan: DayPlan; progress: Progress; game?: GameProgress }
  | { outcome: 'refused'; reason: RefusalReason; message: string; readyAt?: string }
  | { outcome: 'gone' }
  | { outcome: 'notJoined' }
  | { outcome: 'signedOut' }
export type UndoOutcome = { outcome: 'planned'; plan: DayPlan; progress: Progress; game?: GameProgress } | { outcome: 'gone' } | { outcome: 'notJoined' } | { outcome: 'signedOut' }
export type PhotoOutcome = { outcome: 'saved' } | { outcome: 'deleted' } | { outcome: 'refused'; message: string } | { outcome: 'gone' } | { outcome: 'notJoined' } | { outcome: 'signedOut' }

/** Her Streak (#74, DEC-013): days with a Completion, one free rest day a week. Never affects Levels. */
export interface StreakView {
  count: number
  todayDone: boolean
  restUsedThisWeek: boolean
  restDayYesterday: boolean
}
/** Morning with Bestie (#74): a line from Bestie, the sky, this week's Meet up and her Streak. */
export interface MorningCard {
  /** Every line is Bestie's own and shows no name. A server from before 12-25 may still say 'ren'. */
  line: { text: string; by: 'ren' | 'bestie' } | null
  sky: { sunset: string; hot: boolean; hint: string }
  meetUp: { title: string; date: string; time: string | null; location: string | null; url: string | null } | null
  streak: StreakView
  /** Which day of Oriri today is; 1 is the day she joined. Optional: a function from before 12-21 does not send it. */
  day?: number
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
  /** She added it herself: `completionId` is the own activity's id. Optional: a function from before own activities does not send it. */
  own?: boolean
}
export type JournalOutcome = { outcome: 'entries'; entries: JournalEntry[]; /** There is more before these. */ earlier: boolean } | { outcome: 'signedOut' }

/** What she did that Bestie did not suggest: her words and one Pillar. `id` is made here, so a save sent twice is stored once. */
export interface OwnInput { id: string; text: string; pillar: Pillar }
export type AddOwnOutcome =
  | { outcome: 'saved'; entry: JournalEntry; progress: Progress }
  | { outcome: 'refused'; message: string }
  | { outcome: 'signedOut' } | { outcome: 'notJoined' } | { outcome: 'gone' }
export type UndoOwnOutcome = { outcome: 'undone' } | { outcome: 'signedOut' } | { outcome: 'notJoined' } | { outcome: 'gone' }

export type FeelOutcome = { outcome: 'saved'; learns: boolean } | { outcome: 'gone' } | { outcome: 'notJoined' } | { outcome: 'signedOut' }

/** What she sends from "Know a good spot?": the place's own website, its area and what it is for. */
export interface SuggestInput { name: string; website: string; area: string; pillar: Pillar }
/** `thanks` covers a new place and one Ren may already have, so she never learns what is queued. */
export type SuggestOutcome =
  | { outcome: 'thanks' }
  | { outcome: 'tooMany'; message: string }
  | { outcome: 'invalid'; message: string }
  | { outcome: 'signedOut' }

/** Her name on the Profile card: `saved` carries the tidied name (null when she removed it). */
export type FirstNameOutcome =
  | { outcome: 'saved'; firstName: string | null }
  | { outcome: 'refused'; message: string }
  | { outcome: 'gone' }
  | { outcome: 'notJoined' }
  | { outcome: 'signedOut' }

/** Her profile picture: `saved` carries its link and any badge it earned (That's me). */
export type ProfilePhotoOutcome =
  | { outcome: 'saved'; photoUrl: string | null; newBadges: BadgeView[] }
  | { outcome: 'deleted' }
  | { outcome: 'refused'; message: string }
  | { outcome: 'gone' }
  | { outcome: 'notJoined' }
  | { outcome: 'signedOut' }
/** `already`: the minute was started or skipped before. */
export type FirstBreathStartOutcome = { outcome: 'started' } | { outcome: 'already' } | { outcome: 'notJoined' } | { outcome: 'signedOut' }

/** `photoUrl` rides beside the plan: her profile picture's link for the Day ring. */
export type TodayOutcome = { outcome: 'planned'; plan: DayPlan; photoUrl?: string | null } | { outcome: 'none' } | { outcome: 'signedOut' }

export function createBestie(core: Core) {
  return {
    async checkIn(input: CheckInInput): Promise<Result<CheckInOutcome>> {
      const { sawFirstBreath, ...rest } = input
      const body = sawFirstBreath ? { ...rest, sawFirstBreath: true } : rest
      const r = await core.request<{ plan: DayPlan; offerFirstBreath?: boolean }>('POST', '/bestie/check-in', { body })
      if (r.ok) return { ok: true, data: { outcome: 'planned', plan: r.data.plan, ...(r.data.offerFirstBreath === undefined ? {} : { offerFirstBreath: r.data.offerFirstBreath }) } }
      if (r.error.status === 401) return { ok: true, data: { outcome: 'signedOut' } }
      if (r.error.status === 409) return { ok: true, data: { outcome: 'notJoined' } }
      if (r.error.status === 400) return { ok: true, data: { outcome: 'invalid', message: r.error.message } }
      return r
    },

    async today(): Promise<Result<TodayOutcome>> {
      const r = await core.request<{ plan: DayPlan | null; photoUrl?: string | null }>('GET', '/bestie/plan/today')
      if (r.ok) return { ok: true, data: r.data.plan ? { outcome: 'planned', plan: r.data.plan, ...(r.data.photoUrl === undefined ? {} : { photoUrl: r.data.photoUrl }) } : { outcome: 'none' } }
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

    /** How a Suggestion felt (DEC-068), or null to take it back. `learns`: whether Bestie may learn from it. */
    async feel(suggestionId: string, feel: Feel | null): Promise<Result<FeelOutcome>> {
      const r = await core.request<{ learns: boolean }>('POST', `/bestie/suggestions/${encodeURIComponent(suggestionId)}/feel`, { body: { feel } })
      if (r.ok) return { ok: true, data: { outcome: 'saved', learns: r.data.learns } }
      return changeError(r)
    },

    /** She tapped a venue on a card, or the search link (null). Fire and forget: a failed tap is ignored. */
    async placeTap(suggestionId: string, placeId: string | null): Promise<Result<void>> {
      const r = await core.request('POST', `/bestie/suggestions/${encodeURIComponent(suggestionId)}/place-tap`, { body: { placeId } })
      return r.ok ? { ok: true, data: undefined } : r
    },

    /** "Where did you go?": a venue from the card, 'elsewhere', or null to take it back. Optional, earns nothing. */
    async went(completionId: string, went: { placeId: string } | 'elsewhere' | null): Promise<Result<void>> {
      const body = went === null ? { clear: true } : went === 'elsewhere' ? { elsewhere: true } : { placeId: went.placeId }
      const r = await core.request('POST', `/bestie/completions/${encodeURIComponent(completionId)}/went`, { body })
      return r.ok ? { ok: true, data: undefined } : r
    },

    async skip(suggestionId: string): Promise<Result<ChangeOutcome>> {
      const r = await core.request<{ plan: DayPlan; game?: GameProgress }>('POST', `/bestie/suggestions/${encodeURIComponent(suggestionId)}/skip`)
      if (r.ok) return { ok: true, data: { outcome: 'planned', plan: r.data.plan, ...(r.data.game ? { game: r.data.game } : {}) } }
      return changeError(r)
    },

    /** She ticks a Suggestion off (#72). A Me Time may carry her thought, for her Journal. */
    async complete(suggestionId: string, reflection?: string): Promise<Result<CompleteOutcome>> {
      return completionResult(await core.request<CompletionReply>('POST', `/bestie/suggestions/${encodeURIComponent(suggestionId)}/complete`,
        { body: reflection === undefined ? {} : { reflection } }))
    },

    /** Her one minute with Bestie, offered once: starting it (or skipping it) records that she was offered it. */
    async firstBreathStart(): Promise<Result<FirstBreathStartOutcome>> {
      const r = await core.request<{ outcome: 'started' | 'already' }>('POST', '/bestie/first-breath/start')
      if (r.ok) return { ok: true, data: { outcome: r.data.outcome } }
      if (r.error.status === 401) return { ok: true, data: { outcome: 'signedOut' } }
      if (r.error.status === 409) return { ok: true, data: { outcome: 'notJoined' } }
      return r
    },

    /** The minute is up: it joins today's plan as a slice. Refused as `tooSoon` (with `readyAt`) or `notStarted`. */
    async firstBreathDone(): Promise<Result<CompleteOutcome>> {
      return completionResult(await core.request<CompletionReply>('POST', '/bestie/first-breath/done'))
    },

    /** Her thought on a Me Time she ticked today without one, for her Journal. */
    async reflect(completionId: string, reflection: string): Promise<Result<CompleteOutcome>> {
      const r = await core.request<CompletionReply>('POST', `/bestie/completions/${encodeURIComponent(completionId)}/reflection`, { body: { reflection } })
      if (r.ok) return { ok: true, data: planned(r.data) }
      const d = (r.error.details ?? {}) as { reason?: RefusalReason }
      if (r.error.status === 400 && d.reason) return { ok: true, data: { outcome: 'refused', reason: d.reason, message: r.error.message } }
      return changeError(r)
    },

    /** She undoes a mis-tap, the same day. */
    async undo(completionId: string): Promise<Result<UndoOutcome>> {
      const r = await core.request<CompletionReply>('POST', `/bestie/completions/${encodeURIComponent(completionId)}/undo`)
      if (r.ok) return { ok: true, data: planned(r.data) }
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

    /** What she has added herself today, oldest first. */
    async own(): Promise<Result<JournalEntry[]>> {
      const r = await core.request<{ entries: JournalEntry[] }>('GET', '/bestie/own')
      return r.ok ? { ok: true, data: r.data.entries } : r
    },

    async addOwn(input: OwnInput): Promise<Result<AddOwnOutcome>> {
      const r = await core.request<{ entry: JournalEntry; progress?: Progress }>('POST', '/bestie/own', { body: input })
      if (r.ok) return { ok: true, data: { outcome: 'saved', entry: r.data.entry, progress: r.data.progress ?? NO_PROGRESS } }
      if (r.error.status === 400 || r.error.status === 429) return { ok: true, data: { outcome: 'refused', message: r.error.message } }
      return changeError(r)
    },

    async undoOwn(id: string): Promise<Result<UndoOwnOutcome>> {
      const r = await core.request('POST', `/bestie/own/${encodeURIComponent(id)}/undo`)
      return r.ok ? { ok: true, data: { outcome: 'undone' } } : changeError(r)
    },

    async addOwnPhoto(id: string, jpeg: Blob): Promise<Result<PhotoOutcome>> {
      const r = await core.request('POST', `/bestie/own/${encodeURIComponent(id)}/photo`, { blob: jpeg })
      if (r.ok) return { ok: true, data: { outcome: 'saved' } }
      if (r.error.status === 413 || r.error.status === 415) return { ok: true, data: { outcome: 'refused', message: r.error.message } }
      return changeError(r)
    },

    async deleteOwnPhoto(id: string): Promise<Result<PhotoOutcome>> {
      const r = await core.request('DELETE', `/bestie/own/${encodeURIComponent(id)}/photo`)
      return r.ok ? { ok: true, data: { outcome: 'deleted' } } : changeError(r)
    },

    /** Her profile picture, already redrawn as a JPEG in the browser; the server strips its metadata too. */
    async setProfilePhoto(jpeg: Blob): Promise<Result<ProfilePhotoOutcome>> {
      const r = await core.request<{ photoUrl?: string | null; newBadges?: BadgeView[] }>('POST', '/bestie/me/photo', { blob: jpeg })
      if (r.ok) return { ok: true, data: { outcome: 'saved', photoUrl: r.data.photoUrl ?? null, newBadges: r.data.newBadges ?? [] } }
      if (r.error.status === 413 || r.error.status === 415) return { ok: true, data: { outcome: 'refused', message: r.error.message } }
      return changeError(r)
    },

    /** Sets, changes or (with '') removes what Bestie calls her. */
    async setName(name: string): Promise<Result<FirstNameOutcome>> {
      const r = await core.request<{ firstName?: string | null }>('PUT', '/bestie/me/name', { body: { name } })
      if (r.ok) return { ok: true, data: { outcome: 'saved', firstName: r.data.firstName ?? null } }
      if (r.error.status === 400) return { ok: true, data: { outcome: 'refused', message: r.error.message } }
      return changeError(r)
    },

    async deleteProfilePhoto(): Promise<Result<ProfilePhotoOutcome>> {
      const r = await core.request('DELETE', '/bestie/me/photo')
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

/** What complete, first breath, reflect and undo answer with. Everything after `plan` is optional for an older function. */
type CompletionReply = { plan: DayPlan; progress?: Progress; game?: GameProgress }
const planned = (d: CompletionReply) => ({ outcome: 'planned' as const, plan: d.plan, progress: d.progress ?? NO_PROGRESS, ...(d.game ? { game: d.game } : {}) })

/** A Completion's reply: planned, or refused with its reason (tooSoon carries when it opens). */
function completionResult(r: Result<CompletionReply>): Result<CompleteOutcome> {
  if (r.ok) return { ok: true, data: planned(r.data) }
  const d = (r.error.details ?? {}) as { reason?: RefusalReason; readyAt?: string }
  if ((r.error.status === 400 || r.error.status === 409) && d.reason) {
    return { ok: true, data: { outcome: 'refused', reason: d.reason, message: r.error.message, ...(d.readyAt ? { readyAt: d.readyAt } : {}) } }
  }
  return changeError(r)
}

/** The outcomes a swap, skip or options call shares; anything else stays an error. */
function changeError(r: { ok: false; error: FunctionError }) {
  if (r.error.status === 401) return { ok: true as const, data: { outcome: 'signedOut' as const } }
  if (r.error.status === 404) return { ok: true as const, data: { outcome: 'gone' as const } }
  if (r.error.status === 409) return { ok: true as const, data: { outcome: 'notJoined' as const } }
  return r
}
