/**
 * Bestie (GLOSSARY.md): a Member's Check-in in, her Day plan out.
 * - One Suggestion per Pillar, fitted into her time and budget together. A two-Pillar item fills
 *   both of its Pillars with one Suggestion. A Pillar that nothing fits gets its light version.
 * - Each Suggestion has a "why" line; outdoor ones also name today's Dubai sunset, and in the hot
 *   months (May to October) outdoor ranks below indoor but is never banned.
 * - The plan's day is the Dubai calendar date. Checking in again the same day replaces the plan,
 *   and its open Suggestions are marked replaced; completed, swapped and skipped ones stay.
 * - The Check-in and every Suggestion (outcome shown, with the engine version) are recorded
 *   before the plan is returned.
 * - Learning (#71, DEC-008): what she completed (+3), accepted (+1), skipped or swapped (-2) moves
 *   an item up or down, fading in a straight line to nothing over 30 days. One Suggestion per plan is new for her when one fits,
 *   and one day in three that slot leans towards her weakest Pillar.
 * - Learning needs her personalisation Consent (#102, DEC-019): without a yes, nothing weights her
 *   plan or her swap options and the plan does not lean; with one, only outcomes from plans dated on
 *   or after the Dubai day of her latest yes count. Rest and new for you run either way.
 * - Ranking is one number per item (`suits`): her goal, what she did or refused, how often she has seen it
 *   lately, and effort that matches her energy.
 * - Rest (DEC-054, longer since bestie-8): what she completed or was only shown rests 7 days. Resting things
 *   come back only when nothing rested fits, the one she saw longest ago first; on a full day the quick items
 *   (DEC-049) stand in before a repeat. Nothing but a light
 *   version is suggested two days running, and nothing she completed today comes back today.
 * - Feelings (DEC-068), with her Consent: what she loved comes up more, and a little of its kind with it; what is
 *   "Not for me" stays out for 30 days.
 * - Focus (bestie-11): when she picks her Pillars, only those are planned, by focusPlan.ts. One Pillar gives a pick
 *   and up to two others she may do as well, two or more a card each, and the plan may be empty, with a note. A Check-in
 *   without focus (the old app) is planned by the rules above and keeps the bestie-10 label.
 * - Own activities (bestie-12, focus only): what she did that Bestie did not suggest is not suggested again that day, and
 *   with her Consent it lifts the same thing from the next day and counts for its Pillar.
 * - Swap: she picks from up to three that still fit with the rest of today's plan. The old one is
 *   recorded swapped; her pick and the ones she passed on point back to it. In a focus plan the new one covers every
 *   Pillar she picked that the old one filled, and none that another card fills.
 * - The recommendations for one Pillar are ranked: 1 is Bestie's pick, shown; 2 and 3 are `not_picked` until she ticks
 *   them. She may do any or all, the first tick closes her day, and none of them is swapped or skipped.
 *
 * No Deno or network code here, so vitest drives it with the in-memory store.
 * The Postgres store lives in index.tsx (its SQL is replayed in supabase/tests/day_plan_store.test.sql).
 */
import { HOME_AREAS } from './join.ts'
import { CATALOGUE_SEED, FIRST_BREATH_ITEM, FIRST_BREATH_SLUG, SUNSET_SLUG, type Energy, type Goal, type Pillar, type SeedItem } from './catalogueSeed.ts'
import { HOT_MONTHS, LINE_FRESH_DAYS, momentOf, pickLine, skyHint, sunsetMinute, thisWeeksMeetUp, type DailyLine, type MeetUpRow, type MeetUpView } from './morning.ts'
import { cheapestFitting, localise, mapsUrl, shortlistFor, venuesNear, type Localised, type PlaceOffer, type ShortlistEntry } from './placesNearby.ts'
import { centreOf, distanceKm } from './areas.ts'
import { FITS_TIME, allowedFor, filedUnder, focusNote, hardMoveOnEach, keepsPromises, passedOverSince, pickFocus } from './focusPlan.ts'
import { streakOf, type StreakView } from './streak.ts'
import { slugsOf } from './activityWords.ts'
import { badgeViews, ringFrom, settleGame, type BadgeView, type GameProgress, type RingState } from './gameSettle.ts'
import { burstFlags, dubaiDayBounds, mealtimeOf, stripJpegMetadata, type LiveCompletion } from './proof.ts'
import {
  emptySums, levelsFrom, nextAt, nextTier, pointsFor, progressChanges, statusName, statusOf, PILLAR_ORDER,
  type Levels, type NextTier, type ProgressChanges, type RecordedRow, type Status, type Sums, type Tier,
} from './progress.ts'

export type { Energy, Goal, Pillar }
export { ringOf, settleGame, type BadgeView, type GameProgress, type RingState } from './gameSettle.ts'

/** Names the plan-fitting rules. Bump it whenever they change (a fingerprint test enforces this). */
export const BESTIE_ENGINE_VERSION = 'bestie-12'
/** The rules for a Check-in without focus (the old app). They no longer change. */
export const LEGACY_ENGINE_VERSION = 'bestie-10'
const engineFor = (focus: Pillar[] | null) => (focus ? BESTIE_ENGINE_VERSION : LEGACY_ENGINE_VERSION)
/** The Pillar a card is stored under. */
const pillarFor = (i: CatalogueItem, focus: Pillar[] | null) => (focus ? filedUnder(i, focus) : i.pillars[0])

export const PILLARS: Pillar[] = ['move', 'meal', 'mindset', 'meet_up']
const ENERGIES: Energy[] = ['low', 'steady', 'high']
const GOALS: Goal[] = ['recharge', 'focus', 'glow', 'connect', 'unwind']
/** The old names, for plans without focus. Focus plans use FOCUS_PILLAR_NAME. */
const PILLAR_NAME: Record<Pillar, string> = { move: 'Move', meal: 'Meal', mindset: 'Mindset', meet_up: 'Meet up' }

export interface CatalogueItem extends SeedItem {
  id: string
}

/** How a Suggestion felt to her: the heart and the three faces (DEC-068). `skip` is "Not for me". */
export type Feel = 'loved' | 'ok' | 'skip'
export const FEELS: readonly Feel[] = ['loved', 'ok', 'skip']

export type Outcome = 'shown' | 'accepted' | 'swapped' | 'skipped' | 'completed' | 'replaced' | 'not_picked'

export interface CheckInRow {
  id: string
  member_id: string
  energy: Energy
  time_min: number
  budget_aed: number
  goal: Goal | null
  /** The Pillars she asked for, in the order she tapped them; null for a Check-in without focus. */
  focus: Pillar[] | null
  city: string
  area: string
  created_at: string
}

export interface DayPlanRow {
  id: string
  member_id: string
  check_in_id: string
  plan_date: string
  created_at: string
}

export interface SuggestionRow {
  id: string
  catalogue_item_id: string
  pillar: Pillar
  is_light: boolean
  is_new_for_you: boolean
  reason: string
  outcome: Outcome
  engine_version: string
  replaces_id: string | null
  /** How it felt to her, once she says, and when. */
  feel?: Feel | null
  felt_at?: string | null
  /** The snapshot the plan was cut from: real cost, venue minutes, travel each way, scope and the venues shown. */
  cost_aed?: number | null
  activity_min?: number | null
  travel_min?: number | null
  place_scope?: 'nearby' | 'none' | null
  places_shown?: string[] | null
  /** Set on the recommendations for a single Pillar: 1 is Bestie's pick. */
  choice_rank: number | null
  /** Its Catalogue item's slug and Pillars, retired or not. Read with a plan, never written. */
  item_slug?: string | null
  item_pillars?: Pillar[] | null
  /** When she was shown it (her Check-in, or the swap): the quiet flag counts from here. */
  created_at: string
}

export interface StoredPlan {
  plan: DayPlanRow
  checkIn: CheckInRow
  suggestions: SuggestionRow[]
  /** The live (not undone) Completions of this plan's Suggestions. */
  /** `went` is her "Where did you go?" answer: a place id, 'elsewhere', or null. */
  completions: { id: string; suggestion_id: string; completed_at: string; reflection: string | null; went?: string | null }[]
}

export interface PlaceCard { name: string; area: string | null; lat: number; lng: number; googlePlaceId: string | null }

export type NewSuggestion = Omit<SuggestionRow, 'id' | 'outcome' | 'replaces_id' | 'created_at' | 'feel' | 'felt_at' | 'choice_rank' | 'item_slug' | 'item_pillars'>
  & { choice_rank?: number | null }

export interface NewPlan {
  memberId: string
  planDate: string
  at: string
  checkIn: Omit<CheckInRow, 'id' | 'member_id' | 'created_at'>
  /** Shown unless it says otherwise: the others beside Bestie's pick are `not_picked`. */
  suggestions: (NewSuggestion & { outcome?: 'shown' | 'not_picked' })[]
}

export interface NewSwap {
  memberId: string
  planId: string
  /** The Suggestion she swapped away. */
  oldId: string
  at: string
  picked: NewSuggestion
  passedOn: NewSuggestion[]
}

/** One Suggestion she was given, with its day, for learning. */
export interface HistoryRow {
  catalogue_item_id: string
  pillar: Pillar
  outcome: Outcome
  plan_date: string
  choice_rank: number | null
  /** How it felt to her, if she said, and when she last said so (DEC-068). */
  feel?: Feel | null
  felt_at?: string | null
  /** Its Catalogue item's kind, retired or not. */
  item_kind?: string | null
}

export type ProofKind = 'tick' | 'reflection' | 'reach_out'

/** A Completion, with what the rules need from its Suggestion and from its Catalogue item, retired or not. */
export interface CompletionRow {
  id: string
  member_id: string
  suggestion_id: string
  catalogue_item_id: string
  /** When its Suggestion was shown. */
  shown_at: string
  item_pillars: Pillar[] | null
  item_kind: string | null
  item_minutes: number | null
  proof_kind: ProofKind
  reflection: string | null
  photo_path: string | null
  flagged: boolean
  flag_reason: string | null
  completed_at: string
  undone_at: string | null
  /** "Where did you go?": a venue from the shortlist, or somewhere else. Never both. */
  went_place_id?: string | null
  went_elsewhere?: boolean
  /** Whether it was ever paid: it has award rows in the ledger, reversed since or not. */
  earned: boolean
}

/** Something she did that Bestie did not suggest (ownActivities.ts). `body` is hers alone: never log it. */
export interface OwnActivityRow {
  id: string
  member_id: string
  /** The Dubai date she added it. */
  day: string
  body: string
  pillar: Pillar
  /** What the word list picked out: a key from activityWords.ts and a Home area, or null. */
  activity: string | null
  area: string | null
  with_someone: boolean
  photo_path: string | null
  created_at: string
  undone_at: string | null
  /** Whether it was ever paid, reversed since or not. */
  earned: boolean
}
export type NewOwnActivity = Omit<OwnActivityRow, 'photo_path' | 'undone_at' | 'earned'>

/** A Suggestion she wants to complete, with its plan. */
export interface CompletionTarget {
  suggestion: SuggestionRow
  plan_date: string
  plan_active: boolean
}

/** A Dubai day as UTC instants [from, to). */
export interface DayBounds { from: string; to: string }
export interface Award { pillar: Pillar; amount: number }

export interface NewCompletion {
  memberId: string
  suggestionId: string
  proofKind: ProofKind
  reflection: string | null
  at: string
  day: DayBounds
}

/** What a new Completion earns and flags, decided from her other Completions that day. */
export interface CompletionDecision {
  /** The ledger rows it earns, written in the same transaction (#73). */
  points: Award[]
  /** Flag the new Completion too. */
  flagNew: boolean
  /** Her earlier live Completions today that join the flagged burst. */
  flagIds: string[]
}
export const EARNS_NOTHING: CompletionDecision = { points: [], flagNew: false, flagIds: [] }
/** The one reason a Completion is flagged. */
export const FLAG_REASON = 'too_fast'

/** Her thought on a Completion she ticked at `tickedAt`, on `day`. */
export interface NewReflection {
  memberId: string
  completionId: string
  reflection: string
  tickedAt: string
  day: DayBounds
  at: string
}

/** How a Dubai day ended: by minutes completed that day (game rules decide the cut-offs). Order matters: light < full < big. */
export type Grade = 'light' | 'full' | 'big'
/** A day her ring closed (Dubai date, YYYY-MM-DD) and the best grade it reached. */
export interface ClosedDay {
  day: string
  grade: Grade
}
/** A live badge: the Completion that dropped it, for surprise drops, otherwise null. */
export interface EarnedBadge {
  key: string
  earnedAt: string
  completionId: string | null
}

/** What her ledger and member_levels hold, as progressChanges reads them. */
export interface ProgressInputs {
  sums: Sums
  recorded: RecordedRow[]
}

/** The storage port. */
export interface BestieStore {
  getMember(id: string): Promise<{ id: string; home_area: string | null } | null>
  /** Live (not retired) Catalogue items for a city. */
  catalogue(city: string): Promise<CatalogueItem[]>
  /**
   * The database half of the venue filter: approved place with lat/lng, approved activity row, a price and the date it
   * was checked, on a live Catalogue item of that city. Freshness is judged in placesNearby, not here.
   */
  placeOffers(city: string): Promise<PlaceOffer[]>
  /** What a card shows of each place; a place that is no longer approved is simply missing. */
  placeCards(ids: string[]): Promise<Map<string, PlaceCard>>
  activePlan(memberId: string, planDate: string): Promise<StoredPlan | null>
  /**
   * In one transaction: mark her active plan for that date replaced (and its shown or accepted
   * Suggestions replaced), then record the Check-in, the new active plan and its Suggestions, shown unless they say otherwise.
   */
  recordPlan(p: NewPlan): Promise<StoredPlan>
  /** Her Suggestions on plans dated from `sinceDate` on, any outcome. */
  history(memberId: string, sinceDate: string): Promise<HistoryRow[]>
  /** Every Catalogue item she has ever been shown; a recommendation she did not tick (ranked, not picked) does not count. */
  everShown(memberId: string): Promise<string[]>
  /** Moves her Suggestion from one of `from` to `to`, under her member-row lock; false when it is not hers or not in `from`. */
  setOutcome(memberId: string, suggestionId: string, from: Outcome[], to: Outcome, at: string): Promise<boolean>
  /**
   * Saves (or, with null, clears) how her Suggestion felt; false when it is not hers. One from a plan she has
   * since replaced counts too: what she thought of the activity is still true. A swap option she passed on does not.
   */
  setFeel(memberId: string, suggestionId: string, feel: Feel | null, at: string): Promise<boolean>
  /**
   * Logs a tap on a venue of her Suggestion's shortlist. A null place is the search link, allowed for any place
   * Suggestion (place_scope set). False, and nothing written, unless the Suggestion is hers and the place was shown.
   */
  recordPlaceTap(memberId: string, suggestionId: string, placeId: string | null, at: string): Promise<boolean>
  /**
   * "Where did you go?" on her live Completion: a venue of its Suggestion's shortlist, 'elsewhere', or null to clear.
   * False, and nothing written, unless the Completion is hers and live (and a place was shown).
   */
  setWent(memberId: string, completionId: string, went: { placeId: string } | 'elsewhere' | null, at: string): Promise<boolean>
  /**
   * In one transaction: mark the old Suggestion swapped (only if still shown or accepted), then record
   * her pick as shown and the ones she passed on as not_picked, all pointing to it. Null if it was no longer open.
   */
  recordSwap(s: NewSwap): Promise<StoredPlan | null>
  /** Her Suggestion with its plan, any outcome; null when it is not hers. */
  suggestionToComplete(memberId: string, suggestionId: string): Promise<CompletionTarget | null>
  /**
   * In one transaction under her member-row lock: move the Suggestion from shown or accepted (or, for one Pillar's other
   * recommendations, from not_picked while its plan is active) to completed, ask `decide` with her Completions of that day
   * live at `at`, then record the Completion, its points and the flags. Null (and nothing written) if it was not open.
   */
  recordCompletion(c: NewCompletion, decide: (today: CompletionRow[]) => CompletionDecision): Promise<string | null>
  /** Her Completion, live or undone; null when it is not hers. */
  completion(memberId: string, completionId: string): Promise<CompletionRow | null>
  /**
   * In one transaction: set undone_at (only if still live) and move its Suggestion from completed back
   * to what it was (not_picked at rank 2 or 3, else shown), or to replaced when its plan has been replaced since,
   * write one negative ledger row per award (reason 'undo') and take back the surprise badge that Completion dropped. False if it was not live.
   */
  undoCompletion(memberId: string, completionId: string, at: string): Promise<boolean>
  /**
   * In one transaction under her member-row lock: set the Reflection of her live Completion that has none yet, mark its
   * Proof a Reflection, ask `decide` with her Completions of that day live when she ticked it (itself included), and
   * write the ledger rows it returns. False if it was not live or already had one.
   */
  addReflection(r: NewReflection, decide: (then: CompletionRow[]) => Award[]): Promise<boolean>
  /** Her per-Pillar sums from ledger rows created before `before`, and her member_levels rows reached before it (all, when null). */
  progressInputs(memberId: string, before: string | null): Promise<ProgressInputs>
  /**
   * In one transaction under her member-row lock: read her inputs, ask `decide`, then record its Level
   * rows and moment (at `at`) and delete the rows it retracts. Returns what `decide` returned.
   */
  settleProgress(memberId: string, at: string, decide: (i: ProgressInputs) => ProgressChanges): Promise<ProgressChanges>
  /** Sets or clears the photo path of her live Completion. */
  setPhoto(memberId: string, completionId: string, path: string | null): Promise<boolean>
  /**
   * In one transaction under her member-row lock: store the entry and the ledger rows `decide` returns, from her live own
   * activities and Completions of that day. An id already stored as hers is returned as it is, unpaid again. 'refused' when
   * `decide` says null (too many today) or the id is not hers; nothing is written then.
   */
  addOwn(o: NewOwnActivity, day: DayBounds, decide: (own: OwnActivityRow[], completions: CompletionRow[]) => Award[] | null): Promise<OwnActivityRow | 'tooMany' | 'taken'>
  /** Her own activity, live or undone; null when it is not hers. */
  ownActivity(memberId: string, id: string): Promise<OwnActivityRow | null>
  /** Her live own activities, newest first: from the Dubai date `since` on, or added before the instant `before`. */
  ownActivities(memberId: string, q: { since?: string; before?: string }): Promise<OwnActivityRow[]>
  /** In one transaction under her member-row lock: set undone_at (only if live) and reverse its award. Null if it was not live. */
  undoOwn(memberId: string, id: string, at: string): Promise<{ photoPath: string | null } | null>
  /** Sets or clears the photo path of her live own activity. */
  setOwnPhoto(memberId: string, id: string, path: string | null): Promise<boolean>
  /** Her live Completions since `since`, newest first. */
  journal(memberId: string, before: string | null): Promise<CompletionRow[]>
  /** The Dubai dates (YYYY-MM-DD) she checked in on: every one that has a Day plan, replaced or not. */
  checkInDays(memberId: string): Promise<string[]>
  /** Ren's active daily lines. */
  dailyLines(): Promise<DailyLine[]>
  /** The lines she was shown from `sinceDate` on. */
  recentLines(memberId: string, sinceDate: string): Promise<{ lineId: string; shownOn: string }[]>
  /** Records the line she is shown that Dubai day, unless one already is; returns the one stored. */
  recordLine(memberId: string, lineId: string, shownOn: string): Promise<string>
  /** When she joined (Dubai date), her latest personalisation Consent, and her latest Check-in. */
  morningSignals(memberId: string): Promise<{ joinedOn: string; personal: boolean; lastCheckIn: { energy: Energy; goal: Goal | null; focus: Pillar[] | null } | null }>
  /** Her latest personalisation Consent, if it is a yes: the Dubai date she gave it. Null for a no or none (#102). */
  personalisation(memberId: string): Promise<{ since: string } | null>
  /** Her Dubai days that closed, oldest first (the day as YYYY-MM-DD text). */
  closedDays(memberId: string): Promise<ClosedDay[]>
  /** Records the day, or raises its grade (never lowers it); returns the grade stored. */
  upsertClosedDay(memberId: string, day: string, grade: Grade, at: Date): Promise<Grade>
  /** Her live badges. */
  badges(memberId: string): Promise<EarnedBadge[]>
  /**
   * Awards each badge she does not hold live; returns the keys it added. A drop whose Completion is undone
   * (or missing) is not awarded. Meant to run under her member-row lock, like the other writers.
   */
  awardBadges(memberId: string, awards: { key: string; completionId: string | null }[], at: Date): Promise<string[]>
  /** Records the one roll of the surprise-drop dice for a Suggestion; true only for the first roll. */
  recordRoll(suggestionId: string, badgeKey: string | null, at: Date): Promise<boolean>
  /** Minutes of her live Completions in [from, to), the first breath and undone ones left out. */
  todayMinutes(memberId: string, from: Date, to: Date): Promise<number>
  /** Minutes of her live Completions from `since` on, the first breath and undone ones left out. */
  minutesSince(memberId: string, since: Date): Promise<number>
  /** When the first breath was offered to her (ISO), or null. */
  firstBreathOfferedAt(memberId: string): Promise<string | null>
  /** Marks the first breath offered; only the first mark is kept. */
  markFirstBreathOffered(memberId: string, at: Date): Promise<void>
  /** Her profile photo path in the private bucket, or null. */
  profilePhotoPath(memberId: string): Promise<string | null>
  setProfilePhotoPath(memberId: string, path: string | null): Promise<void>
  /** Her first name for the Profile card (what Bestie calls her), or null. */
  firstName(memberId: string): Promise<string | null>
  setFirstName(memberId: string, name: string | null): Promise<void>
  /**
   * Adds a shown Suggestion to her active plan, under her member-row lock; the plan's member and Check-in
   * come from the plan. Null (nothing written) when the plan is not hers or no longer active, or when it is
   * the first-breath item and she has ever had one (on any plan, any day, undone or not): checked under the
   * same lock, so two finishes at once add one.
   */
  /** `at` stamps created_at (the quiet flag counts from it); the live store lets the database say now(), the same instant. */
  appendSuggestion(memberId: string, planId: string, s: NewSuggestion, at?: string): Promise<{ id: string } | null>
}

/** Where this week's Meet ups come from: the Stepsisters moments and events in the key-value store. */
export interface MeetUpSource {
  upcoming(): Promise<MeetUpRow[]>
}

/** Where photos live: the private bucket, reached only by the edge function. */
export interface PhotoStore {
  put(path: string, jpeg: Uint8Array): Promise<void>
  remove(path: string): Promise<void>
  signedUrl(path: string, seconds: number): Promise<string>
}

export interface SuggestionView {
  id: string
  slug: string
  title: string
  pillars: Pillar[]
  /** The Pillar its card sits under. */
  pillar: Pillar
  /** For one Pillar, where Bestie ranked it: 1 is her pick. Null for any other card. */
  choiceRank: number | null
  minutes: number
  costAed: number
  light: boolean
  outdoor: boolean
  energyFit: Energy[]
  why: string
  newForYou: boolean
  /** How it felt to her, or null. */
  feel: Feel | null
  /** Whether her card offers a thought, for her Journal: Me Time at home. Optional, and it earns nothing. */
  needsReflection: boolean
  /** Her live Completion of it, or null. `reflection` is her thought, when she wrote one. */
  done: { completionId: string; at: string; reflection: string | null; went: string | null } | null
  /** Up to three approved venues near her Check-in area, nearest first; a venue no longer approved drops out. */
  places: { id: string; name: string; area: string | null; km: number; mapsUrl: string }[]
  /** 'nearby' with venues, 'none' when no checked venue is near her, null when it needs no place. */
  placeScope: 'nearby' | 'none' | null
  /** Travel there and back, in minutes, on top of `minutes`. */
  travelMin: number
  /** A Maps search for it near her area, only when no checked venue is near her. */
  searchUrl: string | null
}

export interface DayPlan {
  id: string
  date: string
  engineVersion: string
  checkIn: { energy: Energy; minutes: number; budgetAed: number; goal: Goal | null; focus: Pillar[] | null; area: string }
  /** Her cards. For one Pillar only Bestie's pick (and the first breath, once done), ticked or not. */
  suggestions: SuggestionView[]
  /** For one Pillar, up to two other recommendations, best first, ticked or not. She may do them all. */
  choices: SuggestionView[]
  /** Why a Pillar she picked has no card, or null. */
  note: string | null
  /** Today's ring (the daily game): the server decides it, the browser only shows it. */
  ring: RingState
}

/** One of the swap choices: a Catalogue item, not yet a Suggestion. */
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

export type CheckInOutcome =
  | { outcome: 'planned'; plan: DayPlan; offerFirstBreath: boolean }
  | { outcome: 'notJoined' }
  | { outcome: 'invalid'; message: string }

export type SwapOptionsOutcome = { outcome: 'options'; options: SwapOption[] } | { outcome: 'notJoined' } | { outcome: 'notFound' } | { outcome: 'notOffered' }
/** `game` comes with a skip, which can close the ring; a swap never does. */
export type ChangeOutcome = { outcome: 'planned'; plan: DayPlan; game?: GameProgress } | { outcome: 'notJoined' } | { outcome: 'notFound' } | { outcome: 'notOffered' }
/** What a Completion or undo did to her Levels and Status. */
export interface Progress {
  levelUps: { pillar: Pillar; level: number }[]
  moment: (Status & { name: string }) | null
}
export interface ProfileView {
  levels: Levels
  /** Her Levels as they were 30 days ago: the chart's inner outline. */
  levels30: Levels
  points: Sums
  /** Points that reach her next Level, per Pillar; null at Level 10. */
  nextAt: Record<Pillar, number | null>
  status: Status & { name: string }
  /** Her nearest route to the next tier; null at Iconic. */
  nextTier: NextTier | null
  /** Her Status moments, newest first. */
  moments: (Status & { name: string; at: string })[]
  /** Her Streak (#74): it never affects her Levels. */
  streak: StreakView
  /** Her live badges, newest first. Never the hours or minutes behind them. */
  badges: BadgeView[]
  /** Her profile picture, a short-lived signed link; null without one. */
  photoUrl: string | null
  /** What Bestie calls her, if she said: her first name or a nickname. Null until she adds one. */
  firstName: string | null
  /** How many days she closed her ring at Full or Big (30 minutes or more). */
  fullDays: number
}
/** Morning with Bestie (#74, DEC-013). */
export interface MorningCard {
  /** A line from Bestie. `by` is always 'bestie', so an older web app stops signing lines "Ren" too (Khairul, 12-25). */
  line: { text: string; by: 'bestie' } | null
  sky: { sunset: string; hot: boolean; hint: string }
  meetUp: MeetUpView | null
  streak: StreakView
  /** Which day of Oriri today is for her; 1 is the day she joined. */
  day: number
}
export type MorningOutcome = { outcome: 'morning'; card: MorningCard } | { outcome: 'notJoined' }
/** `learns`: whether Bestie may learn from it, which needs her personalisation Consent. */
export type FeelOutcome = { outcome: 'saved'; learns: boolean } | { outcome: 'notJoined' } | { outcome: 'notFound' } | { outcome: 'invalid' }
export type TapOutcome = { outcome: 'saved' } | { outcome: 'notJoined' } | { outcome: 'notFound' }
export type WentOutcome = TapOutcome | { outcome: 'invalid' }
export type ProfileOutcome = { outcome: 'profile'; profile: ProfileView } | { outcome: 'notJoined' }
export type CompleteOutcome =
  | { outcome: 'planned'; plan: DayPlan; progress: Progress; game: GameProgress }
  | { outcome: 'notJoined' }
  | { outcome: 'notFound' }
  /** Only her first breath has a timer. */
  | { outcome: 'tooSoon'; readyAt: string }
  | { outcome: 'reflectionNeeded' }
  | { outcome: 'reflectionTooLong' }
export type UndoOutcome = { outcome: 'planned'; plan: DayPlan; progress: Progress; game: GameProgress } | { outcome: 'notJoined' } | { outcome: 'notFound' }
export type ReflectOutcome =
  | { outcome: 'planned'; plan: DayPlan; progress: Progress }
  | { outcome: 'notJoined' }
  | { outcome: 'notFound' }
  | { outcome: 'reflectionNeeded' }
  | { outcome: 'reflectionTooLong' }
export type PhotoOutcome = { outcome: 'saved' } | { outcome: 'deleted' } | { outcome: 'notJoined' } | { outcome: 'notFound' } | { outcome: 'notJpeg' } | { outcome: 'tooLarge' }
export interface JournalEntry {
  completionId: string
  title: string
  pillars: Pillar[]
  reflection: string | null
  completedAt: string
  photoUrl: string | null
  /** Something she added herself: `completionId` is then the own activity's id. */
  own: boolean
}

/* ── Dubai time ─────────────────────────────────────────────────────────── */
const DUBAI_OFFSET_MS = 4 * 3600_000 // UTC+4, no daylight saving
const DAY_MS = 86_400_000
const dubai = (now: Date) => new Date(now.getTime() + DUBAI_OFFSET_MS)
export const dubaiDate = (now: Date) => dubai(now).toISOString().slice(0, 10)
const dayNumber = (date: string) => Math.round(Date.parse(`${date}T00:00:00Z`) / DAY_MS)
const addDays = (date: string, n: number) => new Date((dayNumber(date) + n) * DAY_MS).toISOString().slice(0, 10)
/**
 * The shortest Check-in: the quickest things in the Catalogue. Below the time a light version of every
 * Pillar needs, Bestie plans a quick pick-me-up instead of turning her away (see `quickFit`).
 */
export const MIN_MINUTES = 5

interface Input {
  energy: Energy
  minutes: number
  budgetAed: number
  /** Always null with focus. */
  goal: Goal | null
  focus: Pillar[] | null
  area: string
}

function parse(raw: unknown, homeArea: string | null): Input | string {
  const b = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  if (!ENERGIES.includes(b.energy as Energy)) return 'Please pick your energy.'
  const minutes = b.minutes
  if (typeof minutes !== 'number' || !Number.isInteger(minutes) || minutes < MIN_MINUTES || minutes > 720) return `Bestie needs at least ${MIN_MINUTES} minutes to find you something.`
  const budget = b.budgetAed
  if (typeof budget !== 'number' || !Number.isFinite(budget) || budget < 0 || budget > 10000) return 'Please pick a budget.'
  const goal = b.goal ?? null
  if (goal !== null && !GOALS.includes(goal as Goal)) return 'That goal is not one Bestie knows.'
  const focus = b.focus ?? null
  if (focus !== null && !(Array.isArray(focus) && focus.length > 0 && new Set(focus).size === focus.length && focus.every((p) => PILLARS.includes(p)))) return 'Please pick at least one.'
  const area = b.area ?? homeArea ?? 'Somewhere else'
  if (typeof area !== 'string' || !(HOME_AREAS as readonly string[]).includes(area)) return 'Please pick an area.'
  return { energy: b.energy as Energy, minutes, budgetAed: budget, goal: focus ? null : goal as Goal | null, focus: focus as Pillar[] | null, area }
}

/* ── Learning ───────────────────────────────────────────────────────────── */
const POINTS: Partial<Record<Outcome, number>> = { completed: 3, accepted: 1, skipped: -2, swapped: -2 }
const FADE_DAYS = 30

/** How much her history lifts (or lowers) an item today: each outcome fades to nothing over 30 days. */
export function personalWeight(rows: HistoryRow[], itemId: string, today: string): number {
  let w = 0
  for (const r of rows) {
    if (r.catalogue_item_id !== itemId) continue
    const age = dayNumber(today) - dayNumber(r.plan_date)
    w += (POINTS[r.outcome] ?? 0) * Math.max(0, 1 - age / FADE_DAYS)
  }
  return w
}

const FEEL_MAX = 2
/** What she loved lifts others of the same kind too, a little: "plan more like this". */
const KIN_LIFT = 0.5
const KIN_MAX = 1

/** How much what she loved lifts an item today (DEC-068), fading over 30 days: the item itself, and a little its kind. */
export function lovedLift(rows: HistoryRow[], item: { id: string; kind: string }, kindOf: (id: string) => string | undefined, today: string): number {
  let own = 0, kin = 0
  for (const r of rows) {
    if (r.feel !== 'loved') continue
    const fade = Math.max(0, 1 - (dayNumber(today) - dayNumber(r.plan_date)) / FADE_DAYS)
    if (r.catalogue_item_id === item.id) own += FEEL_MAX * fade
    else if (kindOf(r.catalogue_item_id) === item.kind) kin += KIN_LIFT * fade
  }
  return Math.min(FEEL_MAX, own) + Math.min(KIN_MAX, kin)
}

/** The items whose latest word from her is "Not for me" (DEC-068). Her history reaches back 30 days, so it lasts that long. */
export function notForHer(rows: HistoryRow[]): Set<string> {
  const latest = new Map<string, HistoryRow>()
  const said = (r: HistoryRow) => r.felt_at ?? r.plan_date
  for (const r of rows) {
    const last = latest.get(r.catalogue_item_id)
    if (r.feel && (!last || said(r) > said(last))) latest.set(r.catalogue_item_id, r)
  }
  return new Set([...latest.values()].filter((r) => r.feel === 'skip').map((r) => r.catalogue_item_id))
}

/* ── Rest (DEC-054) ─────────────────────────────────────────────────────── */
const REST_DONE_DAYS = 7
const REST_SHOWN_DAYS = 7

const PASSED_OVER_DAYS = 7

/**
 * The items resting today, with the last day she saw each. What she completed and what she was only shown
 * both rest for 7 days, today included: checking in again brings something else while something else fits.
 * What she did not pick never rests: `passedOverSince` keeps the other recommendations for one Pillar away for a week, like Bestie's pick.
 * This is not learning, so it needs no personalisation Consent.
 */
export function restOf(rows: HistoryRow[], today: string): Map<string, string> {
  const resting = new Set<string>()
  const lastSeen = new Map<string, string>()
  for (const r of rows) {
    if (r.outcome === 'not_picked') continue
    const age = dayNumber(today) - dayNumber(r.plan_date)
    if (age <= (r.outcome === 'completed' ? REST_DONE_DAYS : REST_SHOWN_DAYS)) resting.add(r.catalogue_item_id)
    if (r.plan_date > (lastSeen.get(r.catalogue_item_id) ?? '')) lastSeen.set(r.catalogue_item_id, r.plan_date)
  }
  return new Map([...resting].map((id) => [id, lastSeen.get(id)!]))
}

/**
 * How often she has seen each item lately: one for each day it was in her plan, fading to nothing over 30
 * days. Like rest, it counts days and reads no preference, so it needs no personalisation Consent.
 */
export function seenOf(rows: HistoryRow[], today: string): Map<string, number> {
  const days = new Map<string, Set<string>>()
  for (const r of rows) {
    if (r.outcome === 'not_picked') continue
    if (!days.has(r.catalogue_item_id)) days.set(r.catalogue_item_id, new Set())
    days.get(r.catalogue_item_id)!.add(r.plan_date)
  }
  const faded = (date: string) => Math.max(0, 1 - (dayNumber(today) - dayNumber(date)) / FADE_DAYS)
  return new Map([...days].map(([id, ds]) => [id, [...ds].reduce((t, d) => t + faded(d), 0)]))
}

/** One day in three the new-for-you slot leans towards her weakest Pillar. */
export const leansWeakest = (planDate: string) => dayNumber(planDate) % 3 === 0

/**
 * Her Pillar with the fewest Completions in the last 30 days. A two-Pillar Completion counts for both, and
 * a tie goes to a different Pillar from one leaning day to the next, so it is not always Move.
 */
function weakestPillar(rows: HistoryRow[], today: string, pillarsOf: (r: HistoryRow) => Pillar[], among: Pillar[]): Pillar {
  const since = addDays(today, -FADE_DAYS)
  const count = (p: Pillar) => rows.filter((r) => r.outcome === 'completed' && pillarsOf(r).includes(p) && r.plan_date >= since).length
  const start = Math.floor(dayNumber(today) / 3) % among.length
  const order = [...among.slice(start), ...among.slice(0, start)]
  return order.reduce((best, p) => (count(p) < count(best) ? p : best))
}

/**
 * The Pillar today's new-for-you slot leans towards, or null. It leans only one day in three, and only
 * with her personalisation Consent (DEC-019): `learnFrom` is null without a yes. `among`: the Pillars it may be.
 */
export function leaningPillar(learnFrom: HistoryRow[] | null, today: string, pillarsOf: (r: HistoryRow) => Pillar[] = (r) => [r.pillar], among: Pillar[] = PILLARS): Pillar | null {
  return learnFrom && leansWeakest(today) ? weakestPillar(learnFrom, today, pillarsOf, among) : null
}

interface Ctx {
  input: Input
  hot: boolean
  weight: (i: CatalogueItem) => number
  /** What she loved, and others like it (DEC-068). */
  loved: (i: CatalogueItem) => number
  /** Not to be suggested today, except as a light version: yesterday's, and what she completed today. */
  banned: Set<string>
  /** Not today at all, light or not: what she completed today, and what she said is not for her. */
  out: Set<string>
  /** What is resting, with the last day she saw it: suggested only when nothing rested fits (DEC-054). */
  resting: Map<string, string>
  /** How often she has seen each item lately. */
  seen: Map<string, number>
  /**
   * What an item would take from `money` and `minutes`, or null when it does not fit. A place activity with venues
   * near her fits when any of them does, at the cheapest that does (ties: nearest, then name); anything else at its
   * own numbers. Ranking still reads the item's `costAed` and `durationMin`.
   */
  fitIn: (i: CatalogueItem, money: number, minutes: number) => Charge | null
  /** What each pick was charged when it was taken: what the plan holds for it until its shortlist is cut. */
  charged: Map<string, Charge>
}

/** Half an hour before today's sunset it is too late to plan to go and see it. */
function sunsetGone(now: Date): boolean {
  const t = dubai(now)
  return t.getUTCHours() * 60 + t.getUTCMinutes() > sunsetMinute(dubaiDate(now)) - 30
}

/** An item's cost, its own minutes and travel there and back, as the plan holds them. */
interface Charge { cost: number; minutes: number; travel: number }
const timeOfCharge = (c: Charge) => c.minutes + c.travel
/** The pick's charge, or for an item never charged (the plan's last-resort light version) its own numbers. */
const chargeOf = (i: CatalogueItem, ctx: Ctx): Charge => ctx.charged.get(i.id) ?? { cost: i.costAed, minutes: i.durationMin, travel: 0 }

/** An own activity lifts what it equals as a tick does, from the next day, fading over 30 days. */
const ownWeight = (own: OwnActivityRow[], slug: string, today: string): number => own.reduce((w, o) =>
  o.day < today && slugsOf(o.activity).includes(slug) ? w + POINTS.completed! * Math.max(0, 1 - (dayNumber(today) - dayNumber(o.day)) / FADE_DAYS) : w, 0)

async function context(store: BestieStore, memberId: string, input: Input, today: string, now: Date) {
  const [full, history, ever, consent, offers, own] = await Promise.all([
    store.catalogue('dubai'), store.history(memberId, addDays(today, -FADE_DAYS)), store.everShown(memberId), store.personalisation(memberId),
    store.placeOffers('dubai'),
    // The old rules (no focus) never read them.
    input.focus ? store.ownActivities(memberId, { since: addDays(today, -FADE_DAYS) }) : Promise.resolve([]),
  ])
  // The first breath is never picked or offered as a swap; `full` stays for looking Suggestions up (view()).
  // What is picked from is fitted with real numbers: a place activity costs and lasts what its cheapest venue near her does.
  // Nor is a sunset she can no longer catch.
  const never = [FIRST_BREATH_SLUG, ...(sunsetGone(now) ? [SUNSET_SLUG] : [])]
  const local = localise(full.filter((i) => !never.includes(i.slug)), offers, input.area, today)
  const catalogue = [...local.values()].map((l) => l.item)
  // Every fresh venue near her, for each place activity that has some.
  const venues = new Map<string, ShortlistEntry[]>()
  for (const i of full) if (local.get(i.id)?.scope === 'nearby') venues.set(i.id, venuesNear(i.id, i.durationMin, offers, input.area, today))
  const yesterday = addDays(today, -1)
  // What Bestie may learn from: nothing without her yes, and only from the day she gave it (DEC-019).
  const learnFrom = consent ? history.filter((r) => r.plan_date >= consent.since) : null
  const learnOwn = consent ? own.filter((o) => o.day >= consent.since) : []
  const weights = new Map(catalogue.map((i) => [i.id, personalWeight(learnFrom ?? [], i.id, today) + ownWeight(learnOwn, i.slug, today)]))
  const doneToday = new Set(history.filter((r) => r.plan_date === today && r.outcome === 'completed').map((r) => r.catalogue_item_id))
  // What she did on her own today is done too. Like rest, this is not learning.
  const ownToday = new Set(own.filter((o) => o.day === today).flatMap((o) => slugsOf(o.activity)))
  for (const i of catalogue) if (ownToday.has(i.slug)) doneToday.add(i.id)
  // One reach-out a day (a second earns nothing), so after one no other is offered.
  if (history.some((r) => r.plan_date === today && r.outcome === 'completed' && r.item_kind === 'reach_out'))
    for (const i of catalogue) if (i.kind === 'reach_out') doneToday.add(i.id)
  const kinds = new Map(full.map((i) => [i.id, i.kind]))
  const out = new Set([...doneToday, ...notForHer(learnFrom ?? [])])
  const ctx: Ctx = {
    input,
    hot: HOT_MONTHS.includes(dubai(new Date(`${today}T08:00:00Z`)).getUTCMonth()),
    weight: (i) => weights.get(i.id) ?? 0,
    loved: (i) => lovedLift(learnFrom ?? [], i, (id) => kinds.get(id), today),
    banned: new Set([...out, ...history.filter((r) => r.plan_date === yesterday && r.outcome !== 'not_picked').map((r) => r.catalogue_item_id)]),
    out,
    resting: restOf(history, today),
    seen: seenOf(history, today),
    fitIn: (i, money, minutes) => {
      const near = venues.get(i.id)
      if (near) {
        const v = cheapestFitting(near, money, minutes)
        return v ? { cost: v.costAed, minutes: v.activityMin, travel: v.travelMin } : null
      }
      return i.durationMin <= minutes && i.costAed <= money ? { cost: i.costAed, minutes: i.durationMin, travel: 0 } : null
    },
    charged: new Map(),
  }
  // For her least-used Pillar, an own activity counts as one done in the Pillar she picked.
  const leanFrom = learnFrom && [...learnFrom, ...learnOwn.map((o): HistoryRow => ({ catalogue_item_id: o.id, pillar: o.pillar, outcome: 'completed', plan_date: o.day, choice_rank: null }))]
  return { catalogue, full, history, leanFrom, ever: new Set(ever), ctx, local, offers }
}

/* ── Fitting ────────────────────────────────────────────────────────────── */
/** Every item that fits her energy is offered, whatever her goal: Stepsisters is one activity among many (DEC-051). */
const offered = (i: CatalogueItem, input: Input) => i.energyFit.includes(input.energy)

/** Rested things first; among resting ones, the one she saw longest ago. */
const restRank = (i: CatalogueItem, ctx: Ctx) => {
  const seen = ctx.resting.get(i.id)
  return seen ? -dayNumber(seen) : 1
}

const GOAL_LIFT = 2
/** A favourite is lifted about as much as her goal, never so much that it crowds everything else out. */
const TASTE_MAX = 2
const SEEN_COST = 0.75
const EFFORT_LIFT = 0.25

/**
 * How well an item suits her today, as one number, so no single reason always wins: her goal, what she has
 * done, refused or loved lately (with her Consent), how often she has seen it already, and effort that matches her
 * energy (a harder one on a high day, an easier one on a low day).
 */
const suits = (i: CatalogueItem, ctx: Ctx) =>
  (ctx.input.goal && i.goals.includes(ctx.input.goal) ? GOAL_LIFT : 0)
  + Math.min(TASTE_MAX, ctx.weight(i))
  + ctx.loved(i)
  - SEEN_COST * (ctx.seen.get(i.id) ?? 0)
  + EFFORT_LIFT * (i.intensity - 1) * (ctx.input.energy === 'high' ? 1 : ctx.input.energy === 'low' ? -1 : 0)

const rank = (i: CatalogueItem, ctx: Ctx) => [
  restRank(i, ctx),
  ctx.hot && i.outdoor ? 0 : 1, // in the heat, indoor first
  suits(i, ctx),
  ctx.input.focus ? 0 : i.pillars.length, // then two-Pillar items, which save time; with focus that lifts nothing
  i.light ? 0 : 1, // a fuller pick before a light version
  i.costAed, // she told us her budget: use it
  i.durationMin,
]
const better = (ctx: Ctx) => (a: CatalogueItem, b: CatalogueItem) => {
  const ra = rank(a, ctx), rb = rank(b, ctx)
  for (let k = 0; k < ra.length; k++) if (ra[k] !== rb[k]) return rb[k] - ra[k]
  return a.slug < b.slug ? -1 : 1
}
const lightFor = (catalogue: CatalogueItem[], p: Pillar, energy: Energy) =>
  catalogue
    .filter((i) => i.light && i.fallback && i.pillars.length === 1 && i.pillars[0] === p && i.energyFit.includes(energy))
    .sort((a, b) => a.durationMin - b.durationMin || (a.slug < b.slug ? -1 : 1))[0]
/** For a plan that would be empty: anything rather than what she did today or said is not for her, then the most rested. */
const lastResort = (ctx: Ctx) => (a: CatalogueItem, b: CatalogueItem) =>
  Number(ctx.out.has(a.id)) - Number(ctx.out.has(b.id)) || restRank(b, ctx) - restRank(a, ctx) || a.durationMin - b.durationMin || (a.slug < b.slug ? -1 : 1)
const samePillars = (a: CatalogueItem, b: CatalogueItem) => [...a.pillars].sort().join() === [...b.pillars].sort().join()

interface Open { filled: Set<Pillar>; time: number; money: number }

/**
 * One pick a Pillar, for as many Pillars as her time and budget hold. Rested things first, Pillar by
 * Pillar; then, for what is still open, rested things from `spare`; then resting things, the one she saw
 * longest ago first (DEC-054). `onPick` sees each pick with what was still open before it.
 */
function fill(catalogue: CatalogueItem[], ctx: Ctx, allowed: (i: CatalogueItem) => boolean, by: (a: CatalogueItem, b: CatalogueItem) => number, onPick?: (pick: CatalogueItem, open: Open) => void, spare: (i: CatalogueItem) => boolean = () => false): CatalogueItem[] {
  const open: Open = { filled: new Set(), time: ctx.input.minutes, money: ctx.input.budgetAed }
  const picked: CatalogueItem[] = []
  const order: Pillar[] = ctx.input.goal === 'connect' ? ['meet_up', 'move', 'meal', 'mindset'] : PILLARS
  const fits = (i: CatalogueItem) => i.pillars.every((q) => !open.filled.has(q)) && ctx.fitIn(i, open.money, open.time) !== null
  const take = (pick: CatalogueItem) => {
    const charge = ctx.fitIn(pick, open.money, open.time)!
    onPick?.(pick, open)
    picked.push(pick)
    ctx.charged.set(pick.id, charge)
    pick.pillars.forEach((q) => open.filled.add(q))
    open.time -= timeOfCharge(charge)
    open.money -= charge.cost
  }
  const rested = (p: Pillar, from: (i: CatalogueItem) => boolean) =>
    catalogue.filter((i) => !ctx.resting.has(i.id) && i.pillars.includes(p) && from(i) && fits(i)).sort(by)[0]
  for (const p of order) {
    const pick = rested(p, allowed)
    if (pick) take(pick)
  }
  // `spare` stands in for a repeat; it never adds a Pillar nothing else would have filled.
  const wouldRepeat = (p: Pillar) => catalogue.some((i) => ctx.resting.has(i.id) && i.pillars.includes(p) && allowed(i) && fits(i))
  for (const p of order) {
    const pick = wouldRepeat(p) ? rested(p, spare) : undefined
    if (pick) take(pick)
  }
  const place = (i: CatalogueItem) => Math.min(...i.pillars.map((q) => order.indexOf(q)))
  for (;;) {
    const pick = catalogue.filter((i) => ctx.resting.has(i.id) && (allowed(i) || (spare(i) && i.pillars.some(wouldRepeat))) && fits(i))
      .sort((a, b) => restRank(b, ctx) - restRank(a, ctx) || place(a) - place(b) || by(a, b))[0]
    if (!pick) return picked
    take(pick)
  }
}

/**
 * The fitted items, and the light versions given because a fuller pick for that Pillar did not fit her time.
 * A Pillar is in the plan only when something fits her (DEC-051): a fuller pick, or a light version that
 * suits her goal. Nothing is forced in, but the plan is never empty.
 */
function fit(catalogue: CatalogueItem[], ctx: Ctx): { items: CatalogueItem[]; shortOnTime: Set<string> } {
  const { input } = ctx
  const shortOnTime = new Set<string>()
  const fuller = (i: CatalogueItem) => !i.light && !ctx.banned.has(i.id) && offered(i, input)
  const light = (i: CatalogueItem) => i.light && !ctx.out.has(i.id) && offered(i, input) && input.goal !== null && i.goals.includes(input.goal)
  const suitingLight = (i: CatalogueItem) => light(i) && i.fallback
  // The quick items (DEC-049) step in on a full day only where she would otherwise get a repeat.
  const quickItem = (i: CatalogueItem) => light(i) && !i.fallback
  const beats = better(ctx)
  const picked = fill(catalogue, ctx, (i) => fuller(i) || suitingLight(i), beats, (pick, open) => {
    // "Short on time" only when a fuller pick she would have got fitted her budget but not her time.
    if (pick.light && catalogue.some((i) => fuller(i) && i.pillars.includes(pick.pillars[0]) && i.pillars.every((q) => !open.filled.has(q))
      && ctx.fitIn(i, open.money, Infinity) !== null && ctx.fitIn(i, open.money, open.time) === null && beats(i, pick) < 0)) shortOnTime.add(pick.id)
  }, quickItem)
  if (!picked.length) {
    const quickest = catalogue
      .filter((i) => i.light && offered(i, input) && i.durationMin <= input.minutes)
      .sort(lastResort(ctx))[0]
    if (!quickest) throw new Error(`catalogue has nothing that fits ${input.minutes} minutes`)
    picked.push(quickest)
  }
  return { items: picked.sort((a, b) => PILLARS.indexOf(a.pillars[0]) - PILLARS.indexOf(b.pillars[0])), shortOnTime }
}

/** Whether her time holds a light version of every Pillar (she picked). When it does not, her day is a quick pick-me-up. */
export const isQuick = (catalogue: CatalogueItem[], input: Input) =>
  (input.focus ?? PILLARS).reduce((t, p) => t + (lightFor(catalogue, p, input.energy)?.durationMin ?? Infinity), 0) > input.minutes

/**
 * In a pick-me-up: what suits her most today, then anything over a fallback (the light versions a
 * full day falls back on; the quick items are made for this), then the quickest and cheapest, so a
 * few small things fit.
 */
const quickRank = (i: CatalogueItem, ctx: Ctx) => [
  restRank(i, ctx),
  ctx.hot && i.outdoor ? 0 : 1,
  suits(i, ctx),
  i.fallback ? 0 : 1,
  -i.durationMin,
  -i.costAed,
]
const quickBetter = (ctx: Ctx) => (a: CatalogueItem, b: CatalogueItem) => {
  const ra = quickRank(a, ctx), rb = quickRank(b, ctx)
  for (let k = 0; k < ra.length; k++) if (ra[k] !== rb[k]) return rb[k] - ra[k]
  return a.slug < b.slug ? -1 : 1
}

/**
 * A quick pick-me-up, for less time than a light version of every Pillar needs: the plan fits her,
 * not the other way round. One pick a Pillar for as many Pillars as her time and budget allow, and
 * never nothing. Light items (the light versions and the quick items, DEC-049) may come back after a day
 * when nothing rested fits, as in a full day.
 */
function quickFit(catalogue: CatalogueItem[], ctx: Ctx): CatalogueItem[] {
  const { input } = ctx
  const allowed = (i: CatalogueItem) => (i.light ? !ctx.out.has(i.id) && i.energyFit.includes(input.energy) : !ctx.banned.has(i.id) && offered(i, input))
  const picked = fill(catalogue, ctx, allowed, quickBetter(ctx))
  if (!picked.length) {
    const quickest = catalogue.filter((i) => i.light && i.durationMin <= input.minutes).sort(lastResort(ctx))[0]
    if (!quickest) throw new Error(`catalogue has nothing that fits ${input.minutes} minutes`)
    picked.push(quickest)
  }
  return picked.sort((a, b) => PILLARS.indexOf(a.pillars[0]) - PILLARS.indexOf(b.pillars[0]))
}

/**
 * Her day for the Pillars she picked: `pickFocus`, given the signals the rules above use. `items` come in Pillar order,
 * as every plan is stored and shown. `maySwapIn` says what `newForYou` may put in an item's place.
 */
function fitFocus(catalogue: CatalogueItem[], full: CatalogueItem[], focus: Pillar[], ctx: Ctx, history: HistoryRow[], today: string) {
  const { input } = ctx
  const passedOver = passedOverSince(history, addDays(today, -PASSED_OVER_DAYS))
  const hardMoves = new Set(full.filter((i) => i.pillars.includes('move') && i.intensity > 1).map((i) => i.id))
  const hardMoveStreak = hardMoveOnEach(history, [addDays(today, -1), addDays(today, -2)], hardMoves)
  const { items, choices } = pickFocus(catalogue, focus, {
    energy: input.energy, minutes: input.minutes, budgetAed: input.budgetAed, hot: ctx.hot, suits: (i) => suits(i, ctx),
    restingSince: (i) => ctx.resting.get(i.id) ?? null, passedOverRecently: (i) => passedOver.has(i.id),
    out: ctx.out, banned: ctx.banned, hardMoveStreak, fitIn: ctx.fitIn,
  })
  for (const p of [...items, ...choices]) ctx.charged.set(p.item.id, p.charge)
  const maySwapIn = (next: CatalogueItem, old: CatalogueItem) => {
    if (!allowedFor(next, focus) || ctx.resting.has(next.id) || passedOver.has(next.id) || choices.some((c) => c.item === next)) return false
    if (focus.length > 1) return true
    const charge = ctx.fitIn(next, input.budgetAed, input.minutes)
    return charge !== null && keepsPromises({ item: next, charge }, { item: old, charge: chargeOf(old, ctx) }, choices, hardMoveStreak)
  }
  return {
    items: [...items].sort((a, b) => PILLARS.indexOf(a.pillar) - PILLARS.indexOf(b.pillar)).map((p) => p.item),
    choices: choices.map((c) => c.item),
    maySwapIn,
  }
}

/**
 * Whether she has a budget, the Pillar has things done at a place, and not one of them fits her time and budget. One
 * with no checked venue near her is judged by its own numbers, as it is when picked.
 */
function nothingNearby(catalogue: CatalogueItem[], focus: Pillar[], pillar: Pillar, ctx: Ctx): boolean {
  const { input } = ctx
  const places = catalogue.filter((i) => i.needsPlace && i.pillars.includes(pillar) && allowedFor(i, focus) && offered(i, input))
  return input.budgetAed > 0 && places.length > 0 && places.every((i) => ctx.fitIn(i, input.budgetAed, input.minutes) === null)
}

/**
 * The new-for-you slot: a pick she has never been shown, or else one swapped in for a pick covering
 * the same Pillars that still fits. Tried in Pillar order, her weakest Pillar first on a leaning day. A focus plan
 * gives the Pillars she picked, and `may` for what it allows in an item's place.
 */
function newForYou(
  catalogue: CatalogueItem[], items: CatalogueItem[], ctx: Ctx, ever: Set<string>, lean: Pillar | null,
  among: Pillar[] = PILLARS, may: (next: CatalogueItem, old: CatalogueItem) => boolean = () => true,
): { items: CatalogueItem[]; fresh: string | null } {
  const order = lean ? [lean, ...among.filter((p) => p !== lean)] : among
  const full = (p: Pillar) => items.find((i) => !i.light && i.pillars.includes(p))
  for (const p of order) {
    const i = full(p)
    if (i && !ever.has(i.id)) return { items, fresh: i.id }
  }
  const slackMin = ctx.input.minutes - items.reduce((t, i) => t + timeOfCharge(chargeOf(i, ctx)), 0)
  const slackAed = ctx.input.budgetAed - items.reduce((t, i) => t + chargeOf(i, ctx).cost, 0)
  for (const p of order) {
    const old = full(p)
    if (!old) continue
    const room = { money: chargeOf(old, ctx).cost + slackAed, minutes: timeOfCharge(chargeOf(old, ctx)) + slackMin }
    const swapIn = catalogue
      .filter((i) => !i.light && !ever.has(i.id) && !ctx.banned.has(i.id) && !items.includes(i) && samePillars(i, old) && offered(i, ctx.input)
        && ctx.fitIn(i, room.money, room.minutes) !== null && may(i, old))
      .sort(better(ctx))[0]
    if (swapIn) {
      ctx.charged.set(swapIn.id, ctx.fitIn(swapIn, room.money, room.minutes)!)
      return { items: items.map((i) => (i === old ? swapIn : i)), fresh: swapIn.id }
    }
  }
  return { items, fresh: null }
}

const GOAL_LINE: Record<Goal, string> = {
  recharge: 'It helps you recharge.', focus: 'It helps you focus.', glow: 'Good for that glow.',
  connect: 'Easy to do with a friend.', unwind: 'It helps you unwind.',
}

const LIGHT_LINES = ['A light version for today. It still counts.', 'Something small for today. It still counts.', 'Keeping this one easy. It still counts.']
const LOW_LINES = ['You said low energy, so this one is gentle.', 'Nothing too demanding today.', 'Easy on a low-energy day.']
/** One of the lines, a different one from day to day and the same all day. */
const lineOf = (lines: string[], i: CatalogueItem, date: string) =>
  lines[(dayNumber(date) + [...i.slug].reduce((t, c) => t + c.charCodeAt(0), 0)) % lines.length]

export function why(i: CatalogueItem, input: Input, date: string, shortOnTime: boolean, fresh = false, quick = false, noneNearby = false): string {
  const parts: string[] = []
  if (noneNearby && !i.needsPlace && !i.outdoor && i.slug !== 'mallwalk') parts.push("Nothing nearby fits your time and budget, so here's something for home.")
  if (fresh) parts.push('New for you.')
  if (quick) parts.push(`A quick pick-me-up for your ${input.minutes} minutes.`)
  else if (i.light) parts.push(shortOnTime ? 'Short on time today, so here is a light version. It still counts.' : lineOf(LIGHT_LINES, i, date))
  else if (input.focus) {
    if (input.energy === 'low') parts.push(lineOf(LOW_LINES, i, date))
    parts.push(FITS_TIME)
  }
  else if (i.pillars.length > 1) parts.push(`Counts for ${i.pillars.map((p) => PILLAR_NAME[p]).join(' + ')}, and it saves time.`)
  else if (input.energy === 'low') {
    parts.push(lineOf(LOW_LINES, i, date))
    if (input.goal && i.goals.includes(input.goal)) parts.push(GOAL_LINE[input.goal])
  }
  else if (input.goal && i.goals.includes(input.goal)) parts.push(GOAL_LINE[input.goal])
  else parts.push(`Fits your ${input.minutes} minutes and your budget.`)
  const { hot, sunset } = skyHint(date)
  if (i.outdoor) parts.push(hot && i.slug !== SUNSET_SLUG ? `Go after the ${sunset} sunset, when it's cooler.` : `Sunset is around ${sunset}.`)
  else if (hot && i.costAed > 0 && (i.kind === 'workout' || i.kind === 'recovery')) parts.push('Indoors and air-conditioned, so any time works.')
  return parts.join(' ')
}

/** What she sees: the Suggestions still in her plan (not swapped away, skipped or passed on). */
const IN_PLAN: Outcome[] = ['shown', 'accepted', 'completed']
/** What she can still swap or skip. */
const OPEN: Outcome[] = ['shown', 'accepted']
/** What she can tick: what is open, and what she has not ticked of one Pillar's other recommendations. */
const tickable = (s: Pick<SuggestionRow, 'outcome' | 'choice_rank'>) => OPEN.includes(s.outcome) || (s.outcome === 'not_picked' && s.choice_rank !== null)

/* ── Places near her (bestie-10) ────────────────────────────────────────── */
type Snapshot = Pick<NewSuggestion, 'cost_aed' | 'activity_min' | 'travel_min' | 'place_scope' | 'places_shown'>
const NO_PLACE: Snapshot = { cost_aed: null, activity_min: null, travel_min: null, place_scope: null, places_shown: null }

/** What a Suggestion already in her plan takes from her budget and day: its snapshot, or the catalogue's numbers for an older one. */
function plannedOf(s: SuggestionRow, byId: Map<string, CatalogueItem>): { cost: number; time: number } {
  const i = byId.get(s.catalogue_item_id)
  return {
    cost: s.cost_aed != null ? Number(s.cost_aed) : i?.costAed ?? 0,
    time: (s.activity_min ?? i?.durationMin ?? 0) + (s.travel_min ?? 0),
  }
}

/**
 * The venues each place item shows, and the numbers it is planned with. Place items are walked in Pillar order; each
 * gets what is left of her budget and time after every other item (the ones already cut at their anchor's numbers,
 * the rest at what they were charged when picked) and `fixed`, the rest of a plan she is swapping in. The nearest
 * venue that fits is the anchor. Because each item was charged at a venue that fitted, one always fits; if none
 * somehow does, it is planned as if no venue were near her.
 */
function cutShortlists(
  items: CatalogueItem[], input: Input, today: string, local: Map<string, Localised>, offers: PlaceOffer[],
  byId: Map<string, CatalogueItem>, charge: (i: CatalogueItem) => Charge, fixed: { cost: number; time: number }[] = [],
): Map<string, Snapshot> {
  const snaps = new Map<string, Snapshot>()
  const costOf = (i: CatalogueItem) => { const sn = snaps.get(i.id); return sn?.cost_aed != null ? sn.cost_aed : charge(i).cost }
  const timeIn = (i: CatalogueItem) => {
    const sn = snaps.get(i.id)
    return sn?.activity_min != null ? sn.activity_min + (sn.travel_min ?? 0) : timeOfCharge(charge(i))
  }
  const none = (i: CatalogueItem): Snapshot => ({ cost_aed: i.costAed, activity_min: i.durationMin, travel_min: 0, place_scope: 'none', places_shown: [] })
  const walk = [...items].sort((a, b) => PILLARS.indexOf(a.pillars[0]) - PILLARS.indexOf(b.pillars[0]))
  for (const item of walk) {
    const l = local.get(item.id)
    const raw = byId.get(item.id) ?? item
    if (!l || l.scope === null) { snaps.set(item.id, NO_PLACE); continue }
    if (l.scope === 'none') { snaps.set(item.id, none(raw)); continue }
    const others = items.filter((i) => i !== item)
    const money = input.budgetAed - others.reduce((t, i) => t + costOf(i), 0) - fixed.reduce((t, f) => t + f.cost, 0)
    const minutes = input.minutes - others.reduce((t, i) => t + timeIn(i), 0) - fixed.reduce((t, f) => t + f.time, 0)
    const entries = shortlistFor(item.id, raw.durationMin, offers, input.area, today, money, minutes)
    const anchor = entries[0]
    if (!anchor) {
      console.log(`bestie: no venue near ${input.area} fits what is left for ${item.slug}; planned without one`)
      snaps.set(item.id, none(raw))
      continue
    }
    snaps.set(item.id, {
      cost_aed: anchor.costAed, activity_min: anchor.activityMin, travel_min: anchor.travelMin, place_scope: 'nearby',
      places_shown: entries.map((e) => e.placeId),
    })
  }
  return snaps
}

/** The cards of every venue a plan shows, in one read. */
async function cardsFor(store: BestieStore, stored: StoredPlan): Promise<Map<string, PlaceCard>> {
  const ids = [...new Set(stored.suggestions.flatMap((s) => s.places_shown ?? []))]
  return ids.length ? store.placeCards(ids) : new Map()
}

/** What to look for on the map when an activity's title is not something a map knows. */
const SEARCH_FOR: Record<string, string> = {
  waterstroll: 'Waterfront promenade', [SUNSET_SLUG]: 'Waterfront promenade', galleryfriend: 'Art gallery', parkwalk: 'Park', parkfriend: 'Park',
  outdoorgym: 'Outdoor gym', coffeefriend: 'Cafe', colleaguelunch: 'Casual lunch',
}
const searchUrlFor = (i: { slug: string; title: string }, area: string) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${SEARCH_FOR[i.slug] ?? i.title} near ${centreOf(area) ? area : 'Dubai'}`)}`

/**
 * Why a Pillar she picked has no card. Every row of the plan counts, whatever became of it or its item, so skipping,
 * swapping or retiring one never makes a note; only the first breath, which nobody asked for, does not.
 */
function noteOf(stored: StoredPlan, byId: Map<string, CatalogueItem>): string | null {
  const c = stored.checkIn
  if (!c.focus) return null
  const covered = stored.suggestions.filter((s) => s.item_slug !== FIRST_BREATH_SLUG).flatMap((s) => [s.pillar, ...(s.item_pillars ?? [])])
  return focusNote([...byId.values()].filter((i) => i.slug !== FIRST_BREATH_SLUG), c.focus, covered, c.energy, c.time_min)
}

/** One Pillar's recommendations beside Bestie's pick: hers to do as well, and `not_picked` until she ticks them. */
const isOther = (s: { choice_rank: number | null }) => (s.choice_rank ?? 0) > 1

function view(stored: StoredPlan, byId: Map<string, CatalogueItem>, ring: RingState, cards: Map<string, PlaceCard>): DayPlan {
  const c = stored.checkIn
  const centre = centreOf(c.area)
  // A Suggestion whose item was retired since (DEC-052 retired the Stepsisters meetup) drops out of the view
  // instead of failing the whole plan.
  const inCatalogue = (s: SuggestionRow) => {
    if (byId.has(s.catalogue_item_id)) return true
    console.log(`bestie: suggestion ${s.id} points at a retired or missing catalogue item; left out of the plan`)
    return false
  }
  const live = stored.suggestions.filter((s) => !isOther(s) && IN_PLAN.includes(s.outcome) && inCatalogue(s))
  const choices = stored.suggestions.filter((s) => isOther(s) && inCatalogue(s)).sort((a, b) => a.choice_rank! - b.choice_rank!)
  const doneBy = new Map(stored.completions.map((x) => [x.suggestion_id, x]))
  const viewOf = (s: SuggestionRow): SuggestionView => {
    const i = byId.get(s.catalogue_item_id)!
    const minutes = s.activity_min ?? i.durationMin
    const placeScope = s.place_scope ?? null
    // A venue closed or unapproved since drops from the card; the plan's numbers stay as they were cut.
    const places = (s.places_shown ?? []).flatMap((id) => {
      const card = cards.get(id)
      if (!card) return []
      const km = centre ? Math.round(distanceKm(centre, card) * 10) / 10 : 0
      return [{ id, name: card.name, area: card.area, km, mapsUrl: mapsUrl(card) }]
    })
    return {
      id: s.id, slug: i.slug, title: i.title, pillars: i.pillars, pillar: s.pillar, choiceRank: s.choice_rank ?? null, minutes, costAed: s.cost_aed != null ? Number(s.cost_aed) : i.costAed,
      light: s.is_light, outdoor: i.outdoor, energyFit: i.energyFit, why: s.reason, newForYou: s.is_new_for_you, feel: s.feel ?? null,
      needsReflection: needsReflection(i),
      done: doneBy.has(s.id) ? { completionId: doneBy.get(s.id)!.id, at: doneBy.get(s.id)!.completed_at, reflection: doneBy.get(s.id)!.reflection ?? null, went: doneBy.get(s.id)!.went ?? null } : null,
      // With no checked venue near her, or every one shown since closed, the card still has something to tap.
      places, placeScope, travelMin: s.travel_min ?? 0,
      searchUrl: placeScope === 'none' || (placeScope === 'nearby' && places.length === 0) ? searchUrlFor(i, c.area) : null,
    }
  }
  return {
    id: stored.plan.id,
    date: stored.plan.plan_date,
    engineVersion: live[0]?.engine_version ?? engineFor(c.focus),
    checkIn: { energy: c.energy, minutes: c.time_min, budgetAed: c.budget_aed, goal: c.goal, focus: c.focus, area: c.area },
    suggestions: live.map(viewOf),
    choices: choices.map(viewOf),
    note: noteOf(stored, byId),
    ring,
  }
}

const inputOf = (c: CheckInRow): Input => ({ energy: c.energy, minutes: c.time_min, budgetAed: Number(c.budget_aed), goal: c.goal, focus: c.focus, area: c.area })

export async function checkIn(store: BestieStore, user: { id: string }, raw: unknown, now: Date): Promise<CheckInOutcome> {
  const member = await store.getMember(user.id)
  if (!member) return { outcome: 'notJoined' }
  const input = parse(raw, member.home_area)
  if (typeof input === 'string') return { outcome: 'invalid', message: input }

  const today = dubaiDate(now)
  if (sawFirstBreath(raw)) await store.markFirstBreathOffered(member.id, now)
  const { catalogue, full, history, leanFrom, ever, ctx, local, offers } = await context(store, member.id, input, today, now)
  const { focus } = input
  const quick = isQuick(catalogue, input)
  const focused = focus && fitFocus(catalogue, full, focus, ctx, history, today)
  const fitted = focused ? { items: focused.items, shortOnTime: new Set<string>() }
    : quick ? { items: quickFit(catalogue, ctx), shortOnTime: new Set<string>() } : fit(catalogue, ctx)
  const pillarsOf = new Map(full.map((i) => [i.id, i.pillars]))
  const among = focus ? PILLARS.filter((p) => focus.includes(p)) : PILLARS
  const lean = leaningPillar(leanFrom, today, (r) => pillarsOf.get(r.catalogue_item_id) ?? [r.pillar], among)
  const { items, fresh } = newForYou(catalogue, fitted.items, ctx, ever, lean, among, focused?.maySwapIn)
  const byId = new Map(full.map((i) => [i.id, i]))
  const cut = (of: CatalogueItem[]) => cutShortlists(of, input, today, local, offers, byId, (i) => chargeOf(i, ctx))
  const snaps = cut(items)
  const row = (i: CatalogueItem, snap: Snapshot | undefined, choiceRank: number | null) => {
    const pillar = pillarFor(i, focus)
    return {
      catalogue_item_id: i.id, pillar, is_light: i.light, is_new_for_you: i.id === fresh,
      reason: why(i, input, today, fitted.shortOnTime.has(i.id), i.id === fresh, quick, !!focus && nothingNearby(catalogue, focus, pillar, ctx)),
      engine_version: engineFor(focus), ...(snap ?? NO_PLACE), choice_rank: choiceRank,
    }
  }
  const stored = await store.recordPlan({
    memberId: member.id,
    planDate: today,
    at: now.toISOString(),
    checkIn: { energy: input.energy, time_min: input.minutes, budget_aed: input.budgetAed, goal: input.goal, focus, city: 'dubai', area: input.area },
    suggestions: [
      ...items.map((i) => row(i, snaps.get(i.id), focus?.length === 1 ? 1 : null)),
      // Each fits her time and budget on its own, so each is cut alone.
      ...(focused?.choices ?? []).map((i, k) => ({ ...row(i, cut([i]).get(i.id), k + 2), outcome: 'not_picked' as const })),
    ],
  })
  const [ring, cards] = await Promise.all([ringFrom(store, member.id, stored, now), cardsFor(store, stored)])
  return {
    outcome: 'planned',
    plan: view(stored, byId, ring, cards),
    offerFirstBreath: (await store.firstBreathOfferedAt(member.id)) === null,
  }
}

/** Her active Day plan for today (Dubai date), or null. */
export async function todayPlan(store: BestieStore, user: { id: string }, now: Date): Promise<DayPlan | null> {
  const stored = await store.activePlan(user.id, dubaiDate(now))
  if (!stored) return null
  const [catalogue, ring, cards] = await Promise.all([store.catalogue('dubai'), ringFrom(store, user.id, stored, now), cardsFor(store, stored)])
  return view(stored, new Map(catalogue.map((i) => [i.id, i])), ring, cards)
}

/* ── Swap and skip ──────────────────────────────────────────────────────── */
type OpenSuggestion =
  | { outcome: 'notJoined' }
  | { outcome: 'notFound' }
  | { outcome: 'notOffered' }
  | { outcome: 'open'; memberId: string; stored: StoredPlan; target: SuggestionRow; today: string }

/**
 * Her Suggestion in today's active plan, still open to swap or skip. One Pillar's recommendations are never swapped or
 * skipped: she does what she likes of them.
 */
async function openSuggestion(store: BestieStore, user: { id: string }, suggestionId: string, now: Date): Promise<OpenSuggestion> {
  const member = await store.getMember(user.id)
  if (!member) return { outcome: 'notJoined' }
  const today = dubaiDate(now)
  const stored = await store.activePlan(member.id, today)
  const target = stored?.suggestions.find((s) => s.id === suggestionId)
  if (target && target.choice_rank !== null) return { outcome: 'notOffered' }
  if (!stored || !target || !OPEN.includes(target.outcome)) return { outcome: 'notFound' }
  return { outcome: 'open', memberId: member.id, stored, target, today }
}

async function alternatives(store: BestieStore, o: Extract<OpenSuggestion, { outcome: 'open' }>, now: Date) {
  const input = inputOf(o.stored.checkIn)
  const today = o.today
  const { catalogue, full, history, ctx, local, offers } = await context(store, o.memberId, input, o.today, now)
  const byId = new Map(full.map((i) => [i.id, i]))
  const old = byId.get(o.target.catalogue_item_id)
  const quick = isQuick(catalogue, input)
  // The rest of today's plan, at the numbers it was cut with.
  const cards = o.stored.suggestions.filter((s) => s.id !== o.target.id && IN_PLAN.includes(s.outcome) && byId.has(s.catalogue_item_id))
  const others = cards.map((s) => plannedOf(s, byId))
  const timeLeft = input.minutes - others.reduce((t, x) => t + x.time, 0)
  const moneyLeft = input.budgetAed - others.reduce((t, x) => t + x.cost, 0)
  // What each option would take from what is left: it is shown, and its shortlist cut, at these numbers.
  const charge = (i: CatalogueItem): Charge => ctx.fitIn(i, moneyLeft, timeLeft) ?? { cost: i.costAed, minutes: i.durationMin, travel: 0 }
  // What an option is planned with if she picks it: the same cut the swap makes, so the list and the card agree.
  const snapOf = (i: CatalogueItem): Snapshot => cutShortlists([i], input, today, local, offers, byId, charge, others).get(i.id) ?? NO_PLACE
  if (!old) return { options: [] as CatalogueItem[], input, byId, quick, snapOf, charge }
  const shownToday = new Set(history.filter((r) => r.plan_date === o.today).map((r) => r.catalogue_item_id))
  const fits = (i: CatalogueItem) => !shownToday.has(i.id) && ctx.fitIn(i, moneyLeft, timeLeft) !== null
  const { focus } = input
  // With focus: every Pillar she picked that the old card filled, and none that another card fills (the first breath fills
  // none). What she did still fills its Pillars once its item is retired; an open card has then left her screen.
  const filled = focus ? old.pillars.filter((p) => focus.includes(p)) : old.pillars
  const taken = o.stored.suggestions
    .filter((s) => s.id !== o.target.id && s.item_slug !== FIRST_BREATH_SLUG && (s.outcome === 'completed' || cards.includes(s)))
    .flatMap((s) => [s.pillar, ...(s.item_pillars ?? [])])
  const covers = (i: CatalogueItem) => !focus ? samePillars(i, old)
    : filled.length > 0 && filled.every((p) => i.pillars.includes(p)) && allowedFor(i, focus) && !i.pillars.some((p) => taken.includes(p))
  const light = filled.length === 1 ? lightFor(catalogue, filled[0], input.energy) : undefined
  const all = [
    ...catalogue.filter((i) => !i.light && !ctx.banned.has(i.id) && covers(i) && offered(i, input) && fits(i)).sort(better(ctx)),
    ...(light && !ctx.out.has(light.id) && covers(light) && fits(light) ? [light] : []),
  ]
  // Resting things are offered only when there is nothing rested (DEC-054).
  const rested = all.filter((i) => !ctx.resting.has(i.id))
  const from = rested.length ? rested : all
  const withLight = from.filter((i) => i === light)
  const fuller = from.filter((i) => i !== light).slice(0, 3 - withLight.length)
  return { options: [...fuller, ...withLight], input, byId, quick, snapOf, charge }
}

/** Up to three things she could do instead. Looking records nothing. */
export async function swapOptions(store: BestieStore, user: { id: string }, suggestionId: string, now: Date): Promise<SwapOptionsOutcome> {
  const o = await openSuggestion(store, user, suggestionId, now)
  if (o.outcome !== 'open') return o
  const { options, input, quick, snapOf, charge } = await alternatives(store, o, now)
  const today = dubaiDate(now)
  return {
    outcome: 'options',
    options: options.map((i) => {
      // A place activity shows its card's numbers (the nearest venue that fits); anything else, what it takes.
      const sn = snapOf(i)
      const c = charge(i)
      return {
        catalogueItemId: i.id, slug: i.slug, title: i.title, pillars: i.pillars,
        minutes: sn.activity_min ?? c.minutes, costAed: sn.cost_aed ?? c.cost,
        light: i.light, outdoor: i.outdoor, why: why(i, input, today, false, false, quick),
      }
    }),
  }
}

/** She picked one of the options: the old Suggestion is swapped, the pick shown, the rest not picked. */
export async function swapSuggestion(store: BestieStore, user: { id: string }, suggestionId: string, catalogueItemId: string, now: Date): Promise<ChangeOutcome> {
  const o = await openSuggestion(store, user, suggestionId, now)
  if (o.outcome !== 'open') return o
  const { options, input, byId, quick, snapOf } = await alternatives(store, o, now)
  const pick = options.find((i) => i.id === catalogueItemId)
  if (!pick) return { outcome: 'notOffered' }
  const today = dubaiDate(now)
  const snap = snapOf(pick)
  // The new card stays under the Pillar the old one was filed under, when it covers that.
  const under = (i: CatalogueItem) => (input.focus && i.pillars.includes(o.target.pillar) ? o.target.pillar : pillarFor(i, input.focus))
  const row = (i: CatalogueItem): NewSuggestion => ({
    catalogue_item_id: i.id, pillar: under(i), is_light: i.light, is_new_for_you: false,
    reason: why(i, input, today, false, false, quick), engine_version: engineFor(input.focus),
  })
  const stored = await store.recordSwap({
    memberId: o.memberId, planId: o.stored.plan.id, oldId: o.target.id, at: now.toISOString(),
    picked: { ...row(pick), ...snap }, passedOn: options.filter((i) => i !== pick).map(row),
  })
  if (!stored) return { outcome: 'notFound' }
  const [ring, cards] = await Promise.all([ringFrom(store, o.memberId, stored, now), cardsFor(store, stored)])
  return { outcome: 'planned', plan: view(stored, byId, ring, cards) }
}

/** She doesn't want this one today. */
export async function skipSuggestion(store: BestieStore, user: { id: string }, suggestionId: string, now: Date): Promise<ChangeOutcome> {
  const o = await openSuggestion(store, user, suggestionId, now)
  if (o.outcome !== 'open') return o
  if (!(await store.setOutcome(o.memberId, o.target.id, OPEN, 'skipped', now.toISOString()))) return { outcome: 'notFound' }
  const game = await settleGame(store, o.memberId, now, null)
  const plan = await todayPlan(store, user, now)
  return plan ? { outcome: 'planned', plan, game } : { outcome: 'notFound' }
}

/**
 * She says how a Suggestion felt (the heart, or a face), changes it, or takes it back with null (DEC-068).
 * It is saved either way; Bestie learns from it only with her personalisation Consent, like every outcome.
 */
export async function feelSuggestion(store: BestieStore, user: { id: string }, suggestionId: string, raw: unknown, now: Date): Promise<FeelOutcome> {
  const member = await store.getMember(user.id)
  if (!member) return { outcome: 'notJoined' }
  if (raw !== null && !FEELS.includes(raw as Feel)) return { outcome: 'invalid' }
  if (!(await store.setFeel(member.id, suggestionId, raw as Feel | null, now.toISOString()))) return { outcome: 'notFound' }
  return { outcome: 'saved', learns: (await store.personalisation(member.id)) !== null }
}

/** A place id is a UUID; anything else is refused before it reaches the store (Postgres would 500 on a bad uuid cast). */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * She tapped a venue on a card, or the search link (placeId null). Logged for Ren's demand numbers; it never changes
 * her plan. A place that was not shown to her, or someone else's Suggestion, writes nothing.
 */
export async function tapPlace(store: BestieStore, user: { id: string }, suggestionId: string, raw: unknown, now: Date): Promise<TapOutcome> {
  const member = await store.getMember(user.id)
  if (!member) return { outcome: 'notJoined' }
  const placeId = (raw as { placeId?: unknown } | null | undefined)?.placeId
  if (placeId !== null && (typeof placeId !== 'string' || !UUID.test(placeId))) return { outcome: 'notFound' }
  if (!(await store.recordPlaceTap(member.id, suggestionId, placeId, now.toISOString()))) return { outcome: 'notFound' }
  return { outcome: 'saved' }
}

/**
 * "Where did you go?", one optional tap after her tick: a venue she was shown, somewhere else, or taking it back.
 * It earns nothing and never blocks anything.
 */
export async function wentTo(store: BestieStore, user: { id: string }, completionId: string, raw: unknown, now: Date): Promise<WentOutcome> {
  const member = await store.getMember(user.id)
  if (!member) return { outcome: 'notJoined' }
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const keys = Object.keys(r)
  if (keys.length !== 1) return { outcome: 'invalid' }
  const went = keys[0] === 'placeId' && typeof r.placeId === 'string' && r.placeId !== '' ? { placeId: r.placeId }
    : keys[0] === 'elsewhere' && r.elsewhere === true ? ('elsewhere' as const)
    : keys[0] === 'clear' && r.clear === true ? null
    : undefined
  if (went === undefined || (went && went !== 'elsewhere' && !UUID.test(went.placeId))) return { outcome: 'invalid' }
  if (!(await store.setWent(member.id, completionId, went, now.toISOString()))) return { outcome: 'notFound' }
  return { outcome: 'saved' }
}

/* ── Completing with Proof (#72, DEC-003) ───────────────────────────────── */
export const MAX_REFLECTION = 280
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024
/** Photos are kept 12 months; the sweeper that removes older ones is its own ticket. */
export const PHOTO_KEEP_MONTHS = 12
const JOURNAL_DAYS = 30
const JOURNAL_PAGE = 30
const PHOTO_URL_SECONDS = 600

/** Whether her card offers a thought, for her Journal: Me Time at home. */
export const needsReflection = (i: CatalogueItem): boolean => takesThought(i) && !i.needsPlace
/** Whether a thought is saved with it. The old app also asks for one at a place, so any Me Time but the first breath. */
const takesThought = (i: CatalogueItem): boolean => i.pillars.includes('mindset') && i.slug !== FIRST_BREATH_SLUG

/**
 * What a tick of `item` at `at` earns, given her other Completions of that day live then. The first breath earns nothing;
 * nor does a Meal once another earned at that mealtime, or a reach-out once another earned that day. Those are saved
 * all the same, and she is not told (Khairul, 2026-12-25).
 */
function awardFor(item: CatalogueItem, kind: ProofKind, at: Date, others: CompletionRow[]): Award[] {
  const earned = others.filter((c) => c.earned)
  const mealPaid = item.pillars.includes('meal')
    && earned.some((c) => c.item_pillars?.includes('meal') && mealtimeOf(new Date(c.completed_at)) === mealtimeOf(at))
  const reachOutPaid = item.kind === 'reach_out' && earned.some((c) => c.item_kind === 'reach_out')
  return item.slug === FIRST_BREATH_SLUG || mealPaid || reachOutPaid ? [] : pointsFor(item, kind)
}
const asLive = (c: CompletionRow): LiveCompletion => ({ id: c.id, completedAt: c.completed_at, shownAt: c.shown_at, minutes: c.item_minutes ?? 0 })

/**
 * She marks one of today's Suggestions done: her own, still open, from today's active plan, or any of the recommendations
 * for her one Pillar. There is no wait: she may have done it before she opened Bestie (DEC-073). The tick earns the points,
 * Me Time included; a Meal or reach-out too many is saved without any (`awardFor`). A thought may come with it, or later the
 * same day (`reflect`). A burst she could not have kept up is flagged quietly: it changes nothing she sees.
 *
 * What it earns is decided in the store's transaction, under her member-row lock, so two Meals ticked at once earn once.
 * Two taps on the same Suggestion are stopped by the one-live-Completion index.
 */
export async function complete(
  store: BestieStore, user: { id: string }, suggestionId: string, proof: { reflection?: unknown }, now: Date, rand: () => number = Math.random,
): Promise<CompleteOutcome> {
  const member = await store.getMember(user.id)
  if (!member) return { outcome: 'notJoined' }
  const target = await store.suggestionToComplete(member.id, suggestionId)
  if (!target || !target.plan_active || target.plan_date !== dubaiDate(now) || !tickable(target.suggestion)) return { outcome: 'notFound' }
  const item = (await store.catalogue('dubai')).find((i) => i.id === target.suggestion.catalogue_item_id)
  if (!item) return { outcome: 'notFound' }

  // The activity's own minutes (its anchor venue's, when it has one), never travel: the quiet flag counts them.
  const minutes = target.suggestion.activity_min ?? item.durationMin

  let reflection: string | null = null
  if (takesThought(item)) {
    reflection = typeof proof.reflection === 'string' ? proof.reflection.trim() || null : null
    if (reflection && reflection.length > MAX_REFLECTION) return { outcome: 'reflectionTooLong' }
  }
  const kind: ProofKind = reflection ? 'reflection' : item.kind === 'reach_out' ? 'reach_out' : 'tick'

  const NEW = '__new__'
  let earnsPoints = false
  const id = await store.recordCompletion({
    memberId: member.id, suggestionId, proofKind: kind, reflection, at: now.toISOString(), day: dubaiDayBounds(now),
  }, (today) => {
    const points = awardFor(item, kind, now, today)
    earnsPoints = points.length > 0
    const flags = burstFlags([
      ...today.map(asLive),
      { id: NEW, completedAt: now.toISOString(), shownAt: target.suggestion.created_at, minutes },
    ])
    return { points, flagNew: flags.includes(NEW), flagIds: flags.filter((f) => f !== NEW) }
  })
  if (!id) return { outcome: 'notFound' }
  const progress = await settle(store, member.id, now)
  const game = await settleGame(store, member.id, now, {
    suggestionId, completionId: id,
    ctx: {
      completedAt: now, pillars: item.pillars, outdoor: item.outdoor, newForYou: target.suggestion.is_new_for_you,
      earnsPoints, slug: item.slug,
    },
  }, rand)
  const plan = await todayPlan(store, user, now)
  return plan ? { outcome: 'planned', plan, progress, game } : { outcome: 'notFound' }
}

/**
 * Records her Level-ups and Status moment after the ledger changed; a same-day undo takes them back.
 * Runs after the Completion (or undo) has committed. If it fails, that write still stands, so this reports
 * no change instead of an error; the next settle writes whatever is missing, and her Profile reads Levels
 * from the ledger either way.
 */
export async function settle(store: BestieStore, memberId: string, now: Date): Promise<Progress> {
  const dayStart = dubaiDayBounds(now).from
  try {
    const ch = await store.settleProgress(memberId, now.toISOString(), (i) => progressChanges({ ...i, dayStart }))
    return { levelUps: ch.levelUps, moment: ch.moment ? { ...ch.moment, name: statusName(ch.moment) } : null }
  } catch (e) {
    console.log(`bestie settleProgress failed for a member: ${e}`)
    return { levelUps: [], moment: null }
  }
}

const PROFILE_LAYER_DAYS = 30
const floorOf = (rows: RecordedRow[]): Partial<Levels> => {
  const f: Partial<Levels> = {}
  for (const r of rows) if (r.kind === 'level' && r.pillar && r.level) f[r.pillar] = Math.max(f[r.pillar] ?? 1, r.level)
  return f
}

/** Her Profile: Levels on the spider chart (now and 30 days ago), her Status and her moments. Private to her. */
export async function profile(store: BestieStore, photos: PhotoStore, user: { id: string }, now: Date): Promise<ProfileOutcome> {
  const member = await store.getMember(user.id)
  if (!member) return { outcome: 'notJoined' }
  const cut = new Date(now.getTime() - PROFILE_LAYER_DAYS * DAY_MS).toISOString()
  const [nowIn, thenIn, days, earned, photoUrl, firstName, closed] = await Promise.all([
    store.progressInputs(member.id, null), store.progressInputs(member.id, cut), store.checkInDays(member.id),
    store.badges(member.id), profilePhotoUrl(store, photos, member.id), store.firstName(member.id), store.closedDays(member.id),
  ])
  const badges = [...earned]
    .sort((a, b) => Date.parse(b.earnedAt) - Date.parse(a.earnedAt))
    .flatMap((b) => badgeViews([b.key], new Date(b.earnedAt)))
  const levels = levelsFrom(nowIn.sums, floorOf(nowIn.recorded))
  const status = statusOf(levels, nowIn.sums)
  const next = {} as Record<Pillar, number | null>
  for (const p of PILLAR_ORDER) next[p] = nextAt(levels[p])
  const moments = nowIn.recorded
    .filter((r) => r.kind === 'status' && r.shape && r.tier)
    .sort((a, b) => Date.parse(b.reachedAt) - Date.parse(a.reachedAt))
    .slice(0, 10)
    .map((r) => { const st = { shape: r.shape!, tier: r.tier as Tier }; return { ...st, name: statusName(st), at: r.reachedAt } })
  return {
    outcome: 'profile',
    profile: {
      levels, levels30: levelsFrom(thenIn.sums, floorOf(thenIn.recorded)), points: { ...emptySums(), ...nowIn.sums },
      nextAt: next, status: { ...status, name: statusName(status) }, nextTier: nextTier(levels, nowIn.sums), moments, streak: streakOf(days, dubaiDate(now)), badges, photoUrl,
      firstName, fullDays: closed.filter((d) => d.grade !== 'light').length,
    },
  }
}

/**
 * The morning card: a line from Bestie picked for her (only with her personalisation Consent;
 * otherwise the day's general line, and nothing recorded), the sunset and heat, this week's Meet up,
 * and her Streak. A failing Meet up source never fails the card.
 */
export async function morning(store: BestieStore, meetUps: MeetUpSource, user: { id: string }, now: Date): Promise<MorningOutcome> {
  const member = await store.getMember(user.id)
  if (!member) return { outcome: 'notJoined' }
  const today = dubaiDate(now)
  const [signals, days, lines] = await Promise.all([store.morningSignals(member.id), store.checkInDays(member.id), store.dailyLines()])
  const streak = streakOf(days, today)
  let line: DailyLine | null
  if (signals.personal) {
    const [recent, inputs] = await Promise.all([store.recentLines(member.id, addDays(today, -LINE_FRESH_DAYS)), store.progressInputs(member.id, null)])
    const already = recent.find((r) => r.shownOn === today)
    const lastHereOn = days.filter((d) => d < today).sort().at(-1) ?? null
    const weakest = [...PILLAR_ORDER].sort((a, b) => (inputs.sums[a] ?? 0) - (inputs.sums[b] ?? 0))[0]
    const moment = momentOf({ today, joinedOn: signals.joinedOn, lastHereOn, streak, lastEnergy: signals.lastCheckIn?.energy ?? null })
    line = (already && lines.find((l) => l.id === already.lineId)) || pickLine(lines,
      { today, personal: true, moment, goal: signals.lastCheckIn?.goal ?? null, energy: signals.lastCheckIn?.energy ?? null, focus: signals.lastCheckIn?.focus ?? null, weakest }, recent)
    if (line && !already) {
      const stored = await store.recordLine(member.id, line.id, today)
      if (stored !== line.id) line = lines.find((l) => l.id === stored) ?? line
    }
  } else {
    line = pickLine(lines, { today, personal: false, moment: 'any', goal: null, energy: null, focus: null, weakest: null }, [])
  }
  let meetUp: MeetUpView | null = null
  try {
    meetUp = thisWeeksMeetUp(await meetUps.upcoming(), today)
  } catch (e) {
    console.log(`bestie/morning: Meet ups unavailable: ${e}`)
  }
  return {
    outcome: 'morning',
    card: { line: line ? { text: line.body, by: 'bestie' } : null, sky: skyHint(today), meetUp, streak, day: Math.max(1, dayNumber(today) - dayNumber(signals.joinedOn) + 1) },
  }
}

/** Her live Completion from today (Dubai date), or null. */
async function todaysCompletion(store: BestieStore, memberId: string, completionId: string, now: Date) {
  const c = await store.completion(memberId, completionId)
  if (!c || c.undone_at) return null
  const { from, to } = dubaiDayBounds(now)
  const at = Date.parse(c.completed_at)
  return at >= Date.parse(from) && at < Date.parse(to) ? c : null
}

/** She undoes a mis-tap, the same day. The row stays as history; its photo goes now. */
export async function undoCompletion(store: BestieStore, photos: PhotoStore, user: { id: string }, completionId: string, now: Date): Promise<UndoOutcome> {
  const member = await store.getMember(user.id)
  if (!member) return { outcome: 'notJoined' }
  const c = await todaysCompletion(store, member.id, completionId, now)
  if (!c || !(await store.undoCompletion(member.id, c.id, now.toISOString()))) return { outcome: 'notFound' }
  if (c.photo_path) await photos.remove(c.photo_path)
  const progress = await settle(store, member.id, now)
  const game = await settleGame(store, member.id, now, null)
  const plan = await todayPlan(store, user, now)
  return plan ? { outcome: 'planned', plan, progress, game } : { outcome: 'notFound' }
}

/* ── One minute with Bestie (the first breath) ─────────────────────────── */
/** The shortest a minute can be told, with a little give for the phone's clock. */
const FIRST_BREATH_MIN_MS = 55_000
const sawFirstBreath = (raw: unknown) => !!raw && typeof raw === 'object' && (raw as Record<string, unknown>).sawFirstBreath === true

/** She starts, or skips, her first breath: it is marked offered, and never offered again. */
export async function firstBreathStart(store: BestieStore, user: { id: string }, now: Date): Promise<{ outcome: 'started' } | { outcome: 'already' } | { outcome: 'notJoined' }> {
  const member = await store.getMember(user.id)
  if (!member) return { outcome: 'notJoined' }
  if ((await store.firstBreathOfferedAt(member.id)) !== null) return { outcome: 'already' }
  await store.markFirstBreathOffered(member.id, now)
  return { outcome: 'started' }
}

/**
 * She finished the minute: once, and only after it could have passed. It joins today's plan as one more
 * Suggestion, done, with no points, and earns Hello, Bestie. Its minute counts toward neither the grade nor her hours.
 */
export async function firstBreathDone(
  store: BestieStore, user: { id: string }, now: Date, rand: () => number = Math.random,
): Promise<CompleteOutcome | { outcome: 'notStarted' }> {
  const member = await store.getMember(user.id)
  if (!member) return { outcome: 'notJoined' }
  const offeredAt = await store.firstBreathOfferedAt(member.id)
  if (offeredAt === null) return { outcome: 'notStarted' }
  const readyAt = new Date(Date.parse(offeredAt) + FIRST_BREATH_MIN_MS)
  if (now < readyAt) return { outcome: 'tooSoon', readyAt: readyAt.toISOString() }

  const stored = await store.activePlan(member.id, dubaiDate(now))
  const item = (await store.catalogue('dubai')).find((i) => i.slug === FIRST_BREATH_SLUG)
  if (!stored || !item || stored.suggestions.some((s) => s.catalogue_item_id === item.id)) return { outcome: 'notFound' }
  const added = await store.appendSuggestion(member.id, stored.plan.id, {
    catalogue_item_id: item.id, pillar: 'mindset', is_light: true, is_new_for_you: false,
    reason: 'One slow minute to start your day.', engine_version: engineFor(stored.checkIn.focus),
  }, now.toISOString())
  if (!added) return { outcome: 'notFound' }
  const completionId = await store.recordCompletion({
    memberId: member.id, suggestionId: added.id, proofKind: 'tick', reflection: null, at: now.toISOString(), day: dubaiDayBounds(now),
  }, () => EARNS_NOTHING)
  if (!completionId) return { outcome: 'notFound' }
  const progress = await settle(store, member.id, now)
  let hello: BadgeView[] = []
  try {
    hello = badgeViews(await store.awardBadges(member.id, [{ key: 'hello_bestie', completionId: null }], now), now)
  } catch (e) {
    console.log(`bestie hello_bestie failed for a member: ${e}`)
  }
  const game = await settleGame(store, member.id, now, {
    suggestionId: added.id, completionId,
    ctx: { completedAt: now, pillars: item.pillars, outdoor: item.outdoor, newForYou: false, earnsPoints: false, slug: item.slug },
  }, rand)
  const plan = await todayPlan(store, user, now)
  return plan ? { outcome: 'planned', plan, progress, game: { ...game, newBadges: [...hello, ...game.newBadges] } } : { outcome: 'notFound' }
}

/**
 * Her thought on a Me Time she ticked today without one, saved to the Completion for her Journal: once, and only that day.
 * The tick has earned the points, so it pays nothing, except for a tick from before 2026-12-25's rule, which has none in
 * the ledger: that one is paid here, if it would have earned them when she ticked it.
 */
export async function reflect(store: BestieStore, user: { id: string }, completionId: string, text: unknown, now: Date): Promise<ReflectOutcome> {
  const member = await store.getMember(user.id)
  if (!member) return { outcome: 'notJoined' }
  const reflection = typeof text === 'string' ? text.trim() : ''
  if (!reflection) return { outcome: 'reflectionNeeded' }
  if (reflection.length > MAX_REFLECTION) return { outcome: 'reflectionTooLong' }
  const c = await todaysCompletion(store, member.id, completionId, now)
  if (!c || c.reflection) return { outcome: 'notFound' }
  const item = (await store.catalogue('dubai')).find((i) => i.id === c.catalogue_item_id)
  if (!item || !takesThought(item)) return { outcome: 'notFound' }
  const saved = await store.addReflection({
    memberId: member.id, completionId: c.id, reflection, tickedAt: c.completed_at, day: dubaiDayBounds(now), at: now.toISOString(),
  }, (then) => (then.some((x) => x.id === c.id && x.earned) ? []
    : awardFor(item, 'reflection', new Date(c.completed_at), then.filter((x) => x.id !== c.id))))
  if (!saved) return { outcome: 'notFound' }
  const progress = await settle(store, member.id, now)
  const plan = await todayPlan(store, user, now)
  return plan ? { outcome: 'planned', plan, progress } : { outcome: 'notFound' }
}

/** An optional photo for one of her Completions: JPEG only, every metadata segment removed, private. */
export async function attachPhoto(store: BestieStore, photos: PhotoStore, user: { id: string }, completionId: string, bytes: Uint8Array): Promise<PhotoOutcome> {
  const member = await store.getMember(user.id)
  if (!member) return { outcome: 'notJoined' }
  const c = await store.completion(member.id, completionId)
  if (!c || c.undone_at) return { outcome: 'notFound' }
  if (bytes.length > MAX_PHOTO_BYTES) return { outcome: 'tooLarge' }
  const clean = stripJpegMetadata(bytes)
  if (!clean) return { outcome: 'notJpeg' }
  const path = `${member.id}/${c.id}.jpg`
  await photos.put(path, clean)
  if (!(await store.setPhoto(member.id, c.id, path))) {
    await photos.remove(path)
    return { outcome: 'notFound' }
  }
  return { outcome: 'saved' }
}

/** She removes a photo herself. */
export async function deletePhoto(store: BestieStore, photos: PhotoStore, user: { id: string }, completionId: string): Promise<PhotoOutcome> {
  const member = await store.getMember(user.id)
  if (!member) return { outcome: 'notJoined' }
  const c = await store.completion(member.id, completionId)
  if (!c || c.undone_at || !c.photo_path) return { outcome: 'notFound' }
  await photos.remove(c.photo_path)
  await store.setPhoto(member.id, c.id, null)
  return { outcome: 'deleted' }
}

/**
 * Her profile picture's signed link (the Bestie tab's avatar and the Profile), or null without one.
 * A link that cannot be signed is null too: a missing avatar must never fail her plan, Profile or upload.
 */
export async function profilePhotoUrl(store: BestieStore, photos: PhotoStore, memberId: string): Promise<string | null> {
  const path = await store.profilePhotoPath(memberId)
  if (!path) return null
  try {
    return await photos.signedUrl(path, PHOTO_URL_SECONDS)
  } catch (e) {
    // The path holds her member id; keep it out of the log.
    console.log(`bestie profile photo link failed: ${String(e).split(memberId).join('<member>')}`)
    return null
  }
}

/**
 * She chooses her profile picture: JPEG only, metadata stripped, one file per Member (a new one
 * overwrites). Her first earns That's me.
 */
export async function setProfilePhoto(
  store: BestieStore, photos: PhotoStore, user: { id: string }, bytes: Uint8Array, now: Date,
): Promise<PhotoOutcome & { newBadges?: BadgeView[] }> {
  const member = await store.getMember(user.id)
  if (!member) return { outcome: 'notJoined' }
  if (bytes.length > MAX_PHOTO_BYTES) return { outcome: 'tooLarge' }
  const clean = stripJpegMetadata(bytes)
  if (!clean) return { outcome: 'notJpeg' }
  const path = `${member.id}/profile.jpg`
  await photos.put(path, clean)
  await store.setProfilePhotoPath(member.id, path)
  let newBadges: BadgeView[] = []
  try {
    newBadges = badgeViews(await store.awardBadges(member.id, [{ key: 'thats_me', completionId: null }], now), now)
  } catch (e) {
    console.log(`bestie thats_me failed for a member: ${e}`)
  }
  return { outcome: 'saved', newBadges }
}

/** The longest first name she can give (the card's headline has room for about this many). */
export const FIRST_NAME_MAX = 30
// A letter first, then letters, marks, spaces, hyphens, apostrophes and dots: a name, never a link, handle or number.
const NAME_SHAPE = /^\p{L}[\p{L}\p{M}' .’-]*$/u

/** What she typed as her name, tidied: trimmed, inner spaces folded. Empty means "remove it". */
export function cleanFirstName(raw: unknown): { ok: true; name: string | null } | { ok: false; reason: 'tooLong' | 'notAName' } {
  if (raw === null || raw === undefined) return { ok: true, name: null }
  if (typeof raw !== 'string') return { ok: false, reason: 'notAName' }
  const name = raw.trim().replace(/\s+/g, ' ')
  if (!name) return { ok: true, name: null }
  if ([...name].length > FIRST_NAME_MAX) return { ok: false, reason: 'tooLong' }
  if (!NAME_SHAPE.test(name)) return { ok: false, reason: 'notAName' }
  return { ok: true, name }
}

/** She sets, changes or (with an empty name) removes what Bestie calls her. */
export async function setFirstName(
  store: BestieStore, user: { id: string }, raw: unknown,
): Promise<{ outcome: 'saved'; firstName: string | null } | { outcome: 'invalid'; reason: 'tooLong' | 'notAName' } | { outcome: 'notJoined' }> {
  const member = await store.getMember(user.id)
  if (!member) return { outcome: 'notJoined' }
  const c = cleanFirstName(raw)
  if (!c.ok) return { outcome: 'invalid', reason: c.reason }
  await store.setFirstName(member.id, c.name)
  return { outcome: 'saved', firstName: c.name }
}

/** She removes her profile picture. The badge stays. */
export async function deleteProfilePhoto(store: BestieStore, photos: PhotoStore, user: { id: string }): Promise<PhotoOutcome> {
  const member = await store.getMember(user.id)
  if (!member) return { outcome: 'notJoined' }
  const path = await store.profilePhotoPath(member.id)
  if (!path) return { outcome: 'notFound' }
  await photos.remove(path)
  await store.setProfilePhotoPath(member.id, null)
  return { outcome: 'deleted' }
}

/** An own activity as her Journal shows it. */
export const ownEntry = async (o: OwnActivityRow, photos: PhotoStore): Promise<JournalEntry> => ({
  completionId: o.id, title: o.body, pillars: [o.pillar], reflection: null, completedAt: o.created_at,
  photoUrl: o.photo_path ? await photos.signedUrl(o.photo_path, PHOTO_URL_SECONDS) : null, own: true,
})

/**
 * Her Journal, newest first, with short-lived photo links: the last 30 days, or with `before` the next
 * page of what she did before that moment. `earlier` says there is more.
 */
export async function journal(store: BestieStore, photos: PhotoStore, user: { id: string }, now: Date, before: string | null = null): Promise<{ entries: JournalEntry[]; earlier: boolean }> {
  const since = new Date(now.getTime() - JOURNAL_DAYS * DAY_MS).toISOString()
  const [ticks, own, catalogue] = await Promise.all([store.journal(user.id, before), store.ownActivities(user.id, before ? { before } : {}), store.catalogue('dubai')])
  // Both kinds in one list before it is cut into pages, so a page never skips or repeats one.
  const all = [...ticks.map((tick) => ({ at: Date.parse(tick.completed_at), tick, own: null })), ...own.map((o) => ({ at: Date.parse(o.created_at), tick: null, own: o }))]
    .sort((a, b) => b.at - a.at)
  const rows = before ? all.slice(0, JOURNAL_PAGE) : all.filter((r) => r.at >= Date.parse(since))
  const byId = new Map(catalogue.map((i) => [i.id, i]))
  const entries = await Promise.all(rows.map(async ({ tick: c, own: o }): Promise<JournalEntry> => {
    if (o) return ownEntry(o, photos)
    const i = byId.get(c!.catalogue_item_id)
    return {
      completionId: c!.id, title: i?.title ?? 'Something from Bestie', pillars: i?.pillars ?? [], reflection: c!.reflection,
      completedAt: c!.completed_at, photoUrl: c!.photo_path ? await photos.signedUrl(c!.photo_path, PHOTO_URL_SECONDS) : null, own: false,
    }
  }))
  return { entries, earlier: rows.length < all.length }
}

/** In-memory photo store for tests. */
export function createMemoryPhotoStore() {
  const files = new Map<string, Uint8Array>()
  const store: PhotoStore & { files: typeof files } = {
    files,
    async put(path, jpeg) { files.set(path, jpeg) },
    async remove(path) { files.delete(path) },
    async signedUrl(path, seconds) { return `memory://${path}?expires=${seconds}` },
  }
  return store
}

/** In-memory store for tests. The Catalogue defaults to the seed, with ids `cat-<slug>`. */
export function createMemoryBestieStore(opts: {
  members?: { id: string; home_area: string | null; joinedOn?: string }[]
  catalogue?: CatalogueItem[]
  lines?: DailyLine[]
  consents?: { memberId: string; purpose: string; granted: boolean; at: string }[]
  offers?: PlaceOffer[]
  placeCards?: Map<string, PlaceCard>
} = {}) {
  const dailyLines = opts.lines ?? []
  const consents = opts.consents ?? []
  const latestPersonalisation = (memberId: string) =>
    consents.filter((c) => c.memberId === memberId && c.purpose === 'personalisation').sort((a, b) => (a.at < b.at ? -1 : 1)).at(-1)
  const memberLines: { memberId: string; lineId: string; shownOn: string }[] = []
  const members = new Map((opts.members ?? []).map((m) => [m.id, m]))
  const items = opts.catalogue ?? [...CATALOGUE_SEED, FIRST_BREATH_ITEM].map((i) => ({ ...i, id: `cat-${i.slug}` }))
  const checkIns: CheckInRow[] = []
  const plans: (DayPlanRow & { status: 'active' | 'replaced' })[] = []
  const suggestions: (SuggestionRow & { day_plan_id: string; member_id: string })[] = []
  const completions: (Omit<CompletionRow, 'catalogue_item_id' | 'shown_at' | 'item_pillars' | 'item_kind' | 'item_minutes' | 'earned'>)[] = []
  const points: { id: number; member_id: string; pillar: Pillar; amount: number; reason: 'completion' | 'undo'; completion_id: string | null; own_activity_id?: string; created_at: string }[] = []
  const own: Omit<OwnActivityRow, 'earned'>[] = []
  const withEarned = (o: (typeof own)[number]): OwnActivityRow => ({ ...o, earned: points.some((x) => x.own_activity_id === o.id && x.reason === 'completion') })
  const levelRows: { id: number; member_id: string; kind: 'level' | 'status'; pillar: Pillar | null; level: number | null; status_shape: string | null; status_tier: string | null; reached_at: string }[] = []
  const closed: { member_id: string; day: string; grade: Grade; closed_at: string }[] = []
  const badgeRows: { member_id: string; badge_key: string; completion_id: string | null; earned_at: string; undone_at: string | null }[] = []
  const placeTaps: { suggestion_id: string; member_id: string; place_id: string | null; tapped_at: string }[] = []
  const rolls = new Map<string, string | null>()
  const firstBreath = new Map<string, string>()
  const photoPaths = new Map<string, string>()
  const firstNames = new Map<string, string>()
  const GRADES: Grade[] = ['light', 'full', 'big']
  const liveMinutes = (memberId: string, from: number, to: number) =>
    completions
      .filter((c) => c.member_id === memberId && !c.undone_at && Date.parse(c.completed_at) >= from && Date.parse(c.completed_at) < to)
      .reduce((sum, c) => {
        // The activity's own minutes (its anchor venue's, when the Suggestion has one), never travel.
        const s = suggestions.find((x) => x.id === c.suggestion_id)
        const item = items.find((i) => i.id === s?.catalogue_item_id)
        return item && item.slug !== FIRST_BREATH_SLUG ? sum + (s?.activity_min ?? item.durationMin) : sum
      }, 0)
  let rowId = 1000
  const inputs = (memberId: string, before: string | null): ProgressInputs => {
    const sums = emptySums()
    for (const r of points) if (r.member_id === memberId && (!before || r.created_at < before)) sums[r.pillar] += r.amount
    const recorded = levelRows
      .filter((r) => r.member_id === memberId && (!before || r.reached_at < before))
      .map((r) => ({ id: String(r.id), kind: r.kind, pillar: r.pillar, level: r.level, shape: r.status_shape, tier: r.status_tier, reachedAt: r.reached_at }))
    return { sums, recorded }
  }
  const withSuggestion = (c: (typeof completions)[number]): CompletionRow => {
    const s = suggestions.find((x) => x.id === c.suggestion_id)!
    const item = items.find((i) => i.id === s.catalogue_item_id)
    return {
      ...c, catalogue_item_id: s.catalogue_item_id, shown_at: s.created_at,
      item_pillars: item?.pillars ?? null, item_kind: item?.kind ?? null, item_minutes: item?.durationMin ?? null,
      earned: points.some((x) => x.completion_id === c.id && x.reason === 'completion'),
    }
  }
  /** Her Completions of a Dubai day that were live at `at`. */
  const dayCompletions = (memberId: string, day: DayBounds, at: string) => completions
    .filter((c) => c.member_id === memberId && c.completed_at >= day.from && c.completed_at < day.to && (!c.undone_at || c.undone_at > at))
    .map(withSuggestion)
  const award = (memberId: string, completionId: string, rows: Award[], at: string) => {
    for (const x of rows) points.push({ id: ++rowId, member_id: memberId, pillar: x.pillar, amount: x.amount, reason: 'completion', completion_id: completionId, created_at: at })
  }
  let n = 0
  const id = (p: string) => `${p}-${++n}`
  const load = (plan: DayPlanRow): StoredPlan => ({
    plan,
    checkIn: checkIns.find((c) => c.id === plan.check_in_id)!,
    suggestions: suggestions.filter((s) => s.day_plan_id === plan.id).map((s) => {
      const item = items.find((i) => i.id === s.catalogue_item_id)
      return { ...s, item_slug: item?.slug ?? null, item_pillars: item?.pillars ?? null }
    }),
    completions: completions
      .filter((c) => !c.undone_at && suggestions.some((s) => s.id === c.suggestion_id && s.day_plan_id === plan.id))
      .map((c) => ({ id: c.id, suggestion_id: c.suggestion_id, completed_at: c.completed_at, reflection: c.reflection,
        went: c.went_elsewhere ? 'elsewhere' : (c.went_place_id ?? null) })),
  })
  const store: BestieStore & {
    checkIns: typeof checkIns; plans: typeof plans; suggestions: typeof suggestions; completions: typeof completions
    points: typeof points; own: typeof own; levelRows: typeof levelRows; consents: typeof consents; placeTaps: typeof placeTaps
    /** Test helper: ledger points from an earlier Completion, at a time. */
    seedPoints(memberId: string, pillar: Pillar, amount: number, at: string): void
  } = {
    checkIns,
    plans,
    suggestions,
    completions,
    points,
    own,
    levelRows,
    consents, placeTaps,
    seedPoints(memberId, pillar, amount, at) {
      points.push({ id: ++rowId, member_id: memberId, pillar, amount, reason: 'completion', completion_id: null, created_at: at })
    },
    async progressInputs(memberId, before) {
      return inputs(memberId, before)
    },
    async settleProgress(memberId, at, decide) {
      const ch = decide(inputs(memberId, null))
      for (let i = levelRows.length - 1; i >= 0; i--) if (levelRows[i].member_id === memberId && ch.retract.includes(String(levelRows[i].id))) levelRows.splice(i, 1)
      for (const u of ch.newLevelRows) levelRows.push({ id: ++rowId, member_id: memberId, kind: 'level', pillar: u.pillar, level: u.level, status_shape: null, status_tier: null, reached_at: at })
      if (ch.moment) levelRows.push({ id: ++rowId, member_id: memberId, kind: 'status', pillar: null, level: null, status_shape: ch.moment.shape, status_tier: ch.moment.tier, reached_at: at })
      return ch
    },
    async getMember(memberId) {
      return members.get(memberId) ?? null
    },
    async catalogue() {
      return items
    },
    async placeOffers() {
      return opts.offers ?? []
    },
    async placeCards(ids) {
      const out = new Map<string, PlaceCard>()
      for (const pid of ids) {
        const c = opts.placeCards?.get(pid)
        if (c) out.set(pid, c)
      }
      return out
    },
    async activePlan(memberId, planDate) {
      const p = plans.find((x) => x.member_id === memberId && x.plan_date === planDate && x.status === 'active')
      return p ? load(p) : null
    },
    async recordPlan(np) {
      for (const p of plans.filter((x) => x.member_id === np.memberId && x.plan_date === np.planDate && x.status === 'active')) {
        p.status = 'replaced'
        for (const s of suggestions) if (s.day_plan_id === p.id && OPEN.includes(s.outcome)) s.outcome = 'replaced'
      }
      const c: CheckInRow = { ...np.checkIn, id: id('ci'), member_id: np.memberId, created_at: np.at }
      checkIns.push(c)
      const plan = { id: id('plan'), member_id: np.memberId, check_in_id: c.id, plan_date: np.planDate, created_at: np.at, status: 'active' as const }
      plans.push(plan)
      for (const s of np.suggestions) suggestions.push({ ...s, id: id('s'), outcome: s.outcome ?? 'shown', choice_rank: s.choice_rank ?? null, replaces_id: null, created_at: np.at, day_plan_id: plan.id, member_id: np.memberId })
      return load(plan)
    },
    async history(memberId, sinceDate) {
      return suggestions
        .filter((s) => s.member_id === memberId)
        .map((s) => ({ s, date: plans.find((p) => p.id === s.day_plan_id)!.plan_date }))
        .filter((x) => x.date >= sinceDate)
        .map(({ s, date }) => ({ catalogue_item_id: s.catalogue_item_id, pillar: s.pillar, outcome: s.outcome, plan_date: date, choice_rank: s.choice_rank, feel: s.feel ?? null, felt_at: s.felt_at ?? null,
          item_kind: items.find((i) => i.id === s.catalogue_item_id)?.kind ?? null }))
    },
    async setFeel(memberId, suggestionId, feel, at) {
      const s = suggestions.find((x) => x.id === suggestionId && x.member_id === memberId && (x.outcome !== 'not_picked' || x.choice_rank !== null))
      if (!s) return false
      s.feel = feel
      s.felt_at = at
      return true
    },
    async recordPlaceTap(memberId, suggestionId, placeId, at) {
      const s = suggestions.find((x) => x.id === suggestionId && x.member_id === memberId)
      if (!s) return false
      if (placeId === null ? !s.place_scope : !(s.places_shown ?? []).includes(placeId)) return false
      placeTaps.push({ suggestion_id: s.id, member_id: memberId, place_id: placeId, tapped_at: at })
      return true
    },
    async setWent(memberId, completionId, went, _at) {
      const c = completions.find((x) => x.id === completionId && x.member_id === memberId && !x.undone_at)
      if (!c) return false
      if (went && went !== 'elsewhere') {
        const s = suggestions.find((x) => x.id === c.suggestion_id)
        if (!(s?.places_shown ?? []).includes(went.placeId)) return false
      }
      c.went_place_id = went && went !== 'elsewhere' ? went.placeId : null
      c.went_elsewhere = went === 'elsewhere'
      return true
    },
    async everShown(memberId) {
      return [...new Set(suggestions.filter((s) => s.member_id === memberId && !(s.outcome === 'not_picked' && s.choice_rank !== null)).map((s) => s.catalogue_item_id))]
    },
    async setOutcome(memberId, suggestionId, from, to) {
      const s = suggestions.find((x) => x.id === suggestionId && x.member_id === memberId && from.includes(x.outcome))
      if (!s) return false
      s.outcome = to
      return true
    },
    async recordSwap(sw) {
      const old = suggestions.find((x) => x.id === sw.oldId && x.member_id === sw.memberId && x.day_plan_id === sw.planId && OPEN.includes(x.outcome))
      if (!old) return null
      old.outcome = 'swapped'
      const add = (s: NewSuggestion, outcome: Outcome) =>
        suggestions.push({ ...s, id: id('s'), outcome, choice_rank: s.choice_rank ?? null, replaces_id: old.id, created_at: sw.at, day_plan_id: sw.planId, member_id: sw.memberId })
      add(sw.picked, 'shown')
      for (const s of sw.passedOn) add(s, 'not_picked')
      return load(plans.find((p) => p.id === sw.planId)!)
    },
    async suggestionToComplete(memberId, suggestionId) {
      const s = suggestions.find((x) => x.id === suggestionId && x.member_id === memberId)
      if (!s) return null
      const p = plans.find((x) => x.id === s.day_plan_id)!
      const { day_plan_id: _plan, member_id: _member, ...suggestion } = s
      return { suggestion, plan_date: p.plan_date, plan_active: p.status === 'active' }
    },
    async recordCompletion(nc, decide) {
      const s = suggestions.find((x) => x.id === nc.suggestionId && x.member_id === nc.memberId && tickable(x))
      if (!s || (s.outcome === 'not_picked' && plans.find((p) => p.id === s.day_plan_id)!.status !== 'active')) return null
      const d = decide(dayCompletions(nc.memberId, nc.day, nc.at))
      s.outcome = 'completed'
      for (const f of completions) if (d.flagIds.includes(f.id) && f.member_id === nc.memberId) { f.flagged = true; f.flag_reason = FLAG_REASON }
      const c = {
        id: id('c'), member_id: nc.memberId, suggestion_id: s.id, proof_kind: nc.proofKind, reflection: nc.reflection, photo_path: null,
        flagged: d.flagNew, flag_reason: d.flagNew ? FLAG_REASON : null, completed_at: nc.at, undone_at: null,
      }
      completions.push(c)
      award(nc.memberId, c.id, d.points, nc.at)
      return c.id
    },
    async completion(memberId, completionId) {
      const c = completions.find((x) => x.id === completionId && x.member_id === memberId)
      return c ? withSuggestion(c) : null
    },
    async undoCompletion(memberId, completionId, at) {
      const c = completions.find((x) => x.id === completionId && x.member_id === memberId && !x.undone_at)
      if (!c) return false
      c.undone_at = at
      for (const x of points.filter((r) => r.completion_id === c.id && r.reason === 'completion'))
        points.push({ ...x, id: ++rowId, amount: -x.amount, reason: 'undo', created_at: at })
      const s = suggestions.find((x) => x.id === c.suggestion_id && x.outcome === 'completed')
      if (s) s.outcome = plans.find((p) => p.id === s.day_plan_id)!.status !== 'active' ? 'replaced' : isOther(s) ? 'not_picked' : 'shown'
      for (const b of badgeRows) if (b.completion_id === c.id && b.member_id === memberId && !b.undone_at) b.undone_at = at
      return true
    },
    async addReflection(r, decide) {
      const c = completions.find((x) => x.id === r.completionId && x.member_id === r.memberId && !x.undone_at && !x.reflection)
      if (!c) return false
      c.reflection = r.reflection
      c.proof_kind = 'reflection'
      award(r.memberId, c.id, decide(dayCompletions(r.memberId, r.day, r.tickedAt)), r.at)
      return true
    },
    async setPhoto(memberId, completionId, path) {
      const c = completions.find((x) => x.id === completionId && x.member_id === memberId && !x.undone_at)
      if (!c) return false
      c.photo_path = path
      return true
    },
    async addOwn(o, day, decide) {
      const had = own.find((x) => x.id === o.id)
      if (had) return had.member_id === o.member_id && !had.undone_at ? withEarned(had) : 'taken'
      const award = decide(own.filter((x) => x.member_id === o.member_id && x.day === o.day && !x.undone_at).map(withEarned),
        dayCompletions(o.member_id, day, o.created_at))
      if (!award) return 'tooMany'
      own.push({ ...o, photo_path: null, undone_at: null })
      for (const x of award) points.push({ id: ++rowId, member_id: o.member_id, pillar: x.pillar, amount: x.amount, reason: 'completion', completion_id: null, own_activity_id: o.id, created_at: o.created_at })
      return withEarned(own.at(-1)!)
    },
    async ownActivity(memberId, ownId) {
      const o = own.find((x) => x.id === ownId && x.member_id === memberId)
      return o ? withEarned(o) : null
    },
    async ownActivities(memberId, q) {
      return own
        .filter((o) => o.member_id === memberId && !o.undone_at && (!q.since || o.day >= q.since) && (!q.before || o.created_at < q.before))
        .map(withEarned)
        .sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
    },
    async undoOwn(memberId, ownId, at) {
      const o = own.find((x) => x.id === ownId && x.member_id === memberId && !x.undone_at)
      if (!o) return null
      o.undone_at = at
      for (const x of points.filter((r) => r.own_activity_id === o.id && r.reason === 'completion'))
        points.push({ ...x, id: ++rowId, amount: -x.amount, reason: 'undo', created_at: at })
      return { photoPath: o.photo_path }
    },
    async setOwnPhoto(memberId, ownId, path) {
      const o = own.find((x) => x.id === ownId && x.member_id === memberId && !x.undone_at)
      if (!o) return false
      o.photo_path = path
      return true
    },
    async journal(memberId, before) {
      return completions
        .filter((c) => c.member_id === memberId && !c.undone_at && (!before || c.completed_at < before))
        .map(withSuggestion)
        .sort((a, b) => (a.completed_at < b.completed_at ? 1 : -1))
    },
    async checkInDays(memberId) {
      return [...new Set(plans.filter((p) => p.member_id === memberId).map((p) => p.plan_date))].sort()
    },
    async dailyLines() {
      return dailyLines.map((l) => ({ ...l }))
    },
    async recentLines(memberId, sinceDate) {
      return memberLines.filter((r) => r.memberId === memberId && r.shownOn >= sinceDate).map(({ lineId, shownOn }) => ({ lineId, shownOn }))
    },
    async recordLine(memberId, lineId, shownOn) {
      const existing = memberLines.find((r) => r.memberId === memberId && r.shownOn === shownOn)
      if (existing) return existing.lineId
      memberLines.push({ memberId, lineId, shownOn })
      return lineId
    },
    async morningSignals(memberId) {
      const consent = latestPersonalisation(memberId)
      const last = checkIns.filter((c) => c.member_id === memberId).at(-1)
      return {
        joinedOn: members.get(memberId)?.joinedOn ?? '2026-01-01',
        personal: consent?.granted ?? false,
        lastCheckIn: last ? { energy: last.energy, goal: last.goal, focus: last.focus } : null,
      }
    },
    async personalisation(memberId) {
      const c = latestPersonalisation(memberId)
      return c?.granted ? { since: dubaiDate(new Date(c.at)) } : null
    },
    async closedDays(memberId) {
      return closed.filter((r) => r.member_id === memberId).map(({ day, grade }) => ({ day, grade })).sort((a, b) => (a.day < b.day ? -1 : 1))
    },
    async upsertClosedDay(memberId, day, grade, at) {
      const row = closed.find((r) => r.member_id === memberId && r.day === day)
      if (!row) {
        closed.push({ member_id: memberId, day, grade, closed_at: at.toISOString() })
        return grade
      }
      if (GRADES.indexOf(grade) > GRADES.indexOf(row.grade)) row.grade = grade
      return row.grade
    },
    async badges(memberId) {
      return badgeRows
        .filter((r) => r.member_id === memberId && !r.undone_at)
        .map((r) => ({ key: r.badge_key, earnedAt: r.earned_at, completionId: r.completion_id }))
    },
    async awardBadges(memberId, awards, at) {
      const added: string[] = []
      for (const a of awards) {
        if (badgeRows.some((r) => r.member_id === memberId && r.badge_key === a.key && !r.undone_at)) continue
        if (a.completionId && !completions.some((c) => c.id === a.completionId && c.member_id === memberId && !c.undone_at)) continue
        badgeRows.push({ member_id: memberId, badge_key: a.key, completion_id: a.completionId, earned_at: at.toISOString(), undone_at: null })
        added.push(a.key)
      }
      return added
    },
    async recordRoll(suggestionId, badgeKey) {
      if (rolls.has(suggestionId)) return false
      rolls.set(suggestionId, badgeKey)
      return true
    },
    async todayMinutes(memberId, from, to) {
      return liveMinutes(memberId, from.getTime(), to.getTime())
    },
    async minutesSince(memberId, since) {
      return liveMinutes(memberId, since.getTime(), Infinity)
    },
    async firstBreathOfferedAt(memberId) {
      return firstBreath.get(memberId) ?? null
    },
    async markFirstBreathOffered(memberId, at) {
      if (!firstBreath.has(memberId)) firstBreath.set(memberId, at.toISOString())
    },
    async profilePhotoPath(memberId) {
      return photoPaths.get(memberId) ?? null
    },
    async setProfilePhotoPath(memberId, path) {
      if (path === null) photoPaths.delete(memberId)
      else photoPaths.set(memberId, path)
    },
    async firstName(memberId) {
      return firstNames.get(memberId) ?? null
    },
    async setFirstName(memberId, name) {
      if (name === null) firstNames.delete(memberId)
      else firstNames.set(memberId, name)
    },
    async appendSuggestion(memberId, planId, ns, at) {
      const plan = plans.find((p) => p.id === planId && p.member_id === memberId && p.status === 'active')
      if (!plan) return null
      const isFirstBreath = (itemId: string) => items.some((i) => i.id === itemId && i.slug === FIRST_BREATH_SLUG)
      if (isFirstBreath(ns.catalogue_item_id) && suggestions.some((x) => x.member_id === memberId && isFirstBreath(x.catalogue_item_id))) return null
      const row = { ...ns, id: id('s'), outcome: 'shown' as const, choice_rank: ns.choice_rank ?? null, replaces_id: null, created_at: at ?? new Date().toISOString(), day_plan_id: plan.id, member_id: memberId }
      suggestions.push(row)
      return { id: row.id }
    },
  }
  return store
}
