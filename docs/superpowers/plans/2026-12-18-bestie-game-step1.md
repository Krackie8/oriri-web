# Bestie game, step 1 (the daily game) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give Bestie a daily game: a graded ring of today's plan, a first-breath minute on day one, badges
(ladders, silent hours milestones, surprise drops), a profile picture, and short moments for the big events.

**Architecture:** The server decides everything. A pure rules module (`game.ts`) grades days and picks badges;
`settleGame()` runs after every Completion, undo and skip (like `settle()` does for Levels) and writes three new
tables through the existing `BestieStore` port, under the member-row lock the existing writers use. Every plan
reply carries the ring's state, so the browser never works out a Member's grade itself. The browser queues
moments from the `game` field the server returns, and keeps a browser-only ring for visitors.

**Tech Stack:** React + TypeScript (Vite), Tailwind and `src/styles/wellness.css`, Hono edge function on Supabase
(`supabase/functions/server`), Postgres migrations, Vitest (`npm test`) for browser and server, SQL twin tests
(`bash supabase/twin/run.sh`).

**Spec:** `docs/superpowers/specs/2026-12-18-bestie-game-design.md` (section "Step 1 in detail"). Decision: DEC-064.
Reviewed against the code on 2026-12-18; line references are from that review.

## Global Constraints

- Grades by minutes completed that Dubai day: **Light** < 30, **Full** 30–89, **Big** ≥ 90.
- A ring closes only with **at least one completed** Suggestion and every Suggestion in the active plan completed
  or skipped/swapped away. Skipping everything never closes it.
- Ladders: Full day ×1, ×7, ×30, ×100 (count Full **and** Big days); Big day ×1, ×7, ×30.
- Hours milestones: 10, 25, 50, 100, 250 hours, counted from Completions **on or after `GAME_LAUNCH`** (no backfill,
  like the Full day count). The total is **never** sent to the Member's browser.
- Surprise drop chance: **1 in 8**, one roll per Suggestion (a Suggestion belongs to one Dubai day), only for
  Completions that earn points, never for `firstbreath`; each surprise badge can drop once; an undo takes its drop
  back.
- A day is recorded once per Dubai day; its grade only goes up (the stored grade is shown, never a recomputed lower
  one); undo never lowers the count or grade or takes a badge back (except a surprise drop made by the undone
  Completion). Undone minutes leave the hours total.
- `firstbreath`: its minute counts toward neither the grade nor the hours; it earns no points (no Reflection on it);
  it is offered once to any Member never offered it, and a visitor who took or skipped it is marked offered when
  she first checks in as a Member.
- Full days and badges never change points, Levels or Status.
- Moments: at most ~1.5 s, tap to dismiss, a still card under reduced motion (`reducedMotion()`, wellness.css rules).
- Badge names are drafts until Ren approves them (release gate, Task 12).
- All days are Dubai days (`Asia/Dubai`). Nothing is built until Khairul starts it (DEC-059).

## Review Focus

1. **Second Check-in after the ring closed** → the day stays at its grade; the new plan's ring shows open slices;
   finishing more raises the grade; no second day is counted. (Task 3 `recheckin keeps and can raise the day`.)
2. **Undo right after the ring closes** → ring reopens, count, grade and ladder badges stay, hours drop.
   (Task 3 `undo after close keeps the day`.)
3. **Skipping the last open Suggestion** → the ring closes and the day is recorded; skipping everything does not.
   (Task 3 `skip can close the ring`, Task 2 `ringClosed needs a completion`.)
4. **Two taps at once, or a drop racing an undo** → no badge twice, no live drop on an undone Completion.
   (Task 1 twin `member_badges_one_live`, `roll once`, `undo frees the drop`.)
5. **A swap after the first-breath slice is done** → the slice stays on the ring. (Task 4 `firstbreath survives a swap`.)

---

## File Structure

| File | Responsibility |
|---|---|
| `supabase/migrations/20261218000100_bestie_daily_game.sql` | New enum, tables, columns, grants, `firstbreath` item |
| `supabase/tests/daily_game_store.test.sql` | SQL twin for every new store statement |
| `supabase/functions/server/game.ts` (+ `game.test.ts`) | Pure rules: grades, ladders, hours, drops, badge catalogue |
| `supabase/functions/server/bestie.ts` | Store port, `settleGame`, ring in plan replies, first breath, profile photo |
| `supabase/functions/server/index.tsx` | Postgres store methods and routes |
| `src/app/wellness/functionClient/bestie.ts` | New calls and types |
| `src/app/wellness/bestie/ringView.ts` (+ test), `DayRing.tsx` | Ring view and component (replaces the Tracker card) |
| `src/app/wellness/bestie/firstBreath.ts` (+ test), `FirstBreath.tsx` | The one-minute breath |
| `src/app/wellness/bestie/momentQueue.ts` (+ test), `GameMoment.tsx` | Moments queue |
| `src/app/wellness/profile/badgesView.ts` (+ test), `Badges.tsx`, `ProfilePhoto.tsx` | Profile additions |
| `supabase/functions/admin/*`, `src/app/admin/OverviewScreen.tsx` | Admin metrics |

---

### Task 1: Schema, store port and the SQL twin

**Files:**
- Create: `supabase/migrations/20261218000100_bestie_daily_game.sql`, `supabase/tests/daily_game_store.test.sql`
- Modify: `supabase/functions/server/bestie.ts` (`BestieStore` :170, `createMemoryBestieStore` :1066),
  `supabase/functions/server/index.tsx` (`postgresBestieStore` :8257, `undoCompletion` store :8418–8438),
  `supabase/functions/server/catalogueSeed.ts`
- Test: `supabase/functions/server/bestie.game.store.test.ts`

**Interfaces:**
- Produces (in `bestie.ts`):
  - `type Grade = 'light' | 'full' | 'big'`; `interface ClosedDay { day: string /* YYYY-MM-DD Dubai */; grade: Grade }`
  - `interface EarnedBadge { key: string; earnedAt: string; completionId: string | null }`
  - `BestieStore` gains:
    - `closedDays(memberId): Promise<ClosedDay[]>` — `day` read with `to_char(day,'YYYY-MM-DD')` (postgres.js
      returns JS Dates otherwise, the #74 trap in `storeSql.test.ts:27`)
    - `upsertClosedDay(memberId, day: string, grade: Grade, at: Date): Promise<Grade>` — insert, or
      `grade = greatest(closed_days.grade, excluded.grade)`; returns the stored grade
    - `badges(memberId): Promise<EarnedBadge[]>` — live only
    - `awardBadges(memberId, awards: { key: string; completionId: string | null }[], at: Date): Promise<string[]>` —
      one `insert … select from json_to_recordset(${tx.json(awards)}) … on conflict (member_id, badge_key) where
      undone_at is null do nothing returning badge_key`
    - `recordRoll(suggestionId, badgeKey: string | null, at: Date): Promise<boolean>` — `insert … on conflict do
      nothing returning`; true only for the first roll (replaces any check-then-act)
    - `todayMinutes(memberId, from: Date, to: Date): Promise<number>` and
      `minutesSince(memberId, since: Date): Promise<number>` — sum of `catalogue_items.duration_min` over live
      Completions (`completions → suggestions.catalogue_item_id → catalogue_items`), excluding slug `firstbreath`
    - `firstBreathOfferedAt(memberId): Promise<string | null>`, `markFirstBreathOffered(memberId, at): Promise<void>`
      (sets only when null)
    - `profilePhotoPath(memberId): Promise<string | null>`, `setProfilePhotoPath(memberId, path: string | null): Promise<void>`
    - `appendSuggestion(memberId, planId: string, s: NewSuggestion): Promise<{ id: string } | null>` — under the
      member lock, reads `member_id`/`check_in_id` from the active plan; null if the plan isn't active
  - The existing `undoCompletion` store transaction also sets `undone_at` on `member_badges` rows with that
    `completion_id` (the drop is taken back atomically with the undo; no separate call).
- Produces (in `catalogueSeed.ts`): `FIRST_BREATH_SLUG = 'firstbreath'`, `FIRST_BREATH_ITEM: SeedItem` (Mindset,
  light, 1 min, cost 0, all energies, goals `{recharge,unwind,focus}`, not fallback) and `firstBreathSql()`. **Not**
  in `QUICK_SEED` or `CATALOGUE_SEED`; the memory store adds it to its catalogue separately.

- [ ] **Step 1: Write the migration**, following `20261203000100_bestie_push.sql` (`set lock_timeout`, RLS on, no
  policies, explicit `grant … to service_role` since the bestie schema grants nothing by default):
  - `create type bestie.day_grade as enum ('light','full','big')` (declaration order makes `greatest()` correct)
  - `bestie.closed_days(member_id uuid references bestie.members on delete cascade, day date, grade bestie.day_grade
    not null, closed_at timestamptz not null, primary key (member_id, day))`
  - `bestie.member_badges(id uuid pk default gen_random_uuid(), member_id … on delete cascade, badge_key text not
    null, completion_id uuid references bestie.completions on delete set null, earned_at timestamptz not null,
    undone_at timestamptz)`; unique index `member_badges_one_live` on `(member_id, badge_key) where undone_at is null`
  - `bestie.drop_rolls(suggestion_id uuid primary key references bestie.suggestions on delete cascade, badge_key
    text, rolled_at timestamptz not null)`
  - `alter table bestie.members add column first_breath_offered_at timestamptz, add column photo_path text`
  - the `firstbreath` catalogue item, exactly `firstBreathSql()`
- [ ] **Step 2: Write the SQL twin** `daily_game_store.test.sql` with the exact statements of the Postgres methods
  (Step 5): grade `full` then `light` → `full`, then `big` → `big`; `member_badges_one_live` (second award returns
  no row); `roll once` (second `recordRoll` returns no row); `undo frees the drop` (undo sets `undone_at`, a later
  award of the key inserts); minutes exclude undone and `firstbreath`; `appendSuggestion` on a replaced plan
  inserts nothing; deleting the auth user cascades.
- [ ] **Step 3: Write failing memory-store tests** in `bestie.game.store.test.ts` for the same behaviours, plus
  `the migration contains firstBreathSql()`.
- [ ] **Step 4: Run** `npx vitest run supabase/functions/server/bestie.game.store.test.ts` → FAIL.
- [ ] **Step 5: Implement** the memory and Postgres methods (writes inside `tx` under the member-row lock, as
  `settleProgress` :8463 does) and `firstBreathSql()`.
- [ ] **Step 6: Run** `npm test` (seed length-6, slug and fingerprint tests unchanged) and `bash supabase/twin/run.sh` → PASS.
- [ ] **Step 7: Commit** `feat(bestie): daily game tables and store`.

### Task 2: Pure game rules

**Files:** Create `supabase/functions/server/game.ts`, `supabase/functions/server/game.test.ts`

**Interfaces:**
- Produces:
  - `GRADE_FULL_AT = 30`, `GRADE_BIG_AT = 90`, `DROP_CHANCE = 1 / 8`, `HOURS_MILESTONES = [10, 25, 50, 100, 250]`,
    `GAME_LAUNCH: Date` (set at release, Task 12)
  - `gradeOf(minutes: number): Grade`; `gradeRank(g: Grade): 1 | 2 | 3`
  - `dubaiDay(at: Date): string` — `YYYY-MM-DD` in Dubai (bounds via `proof.ts` `dubaiDayBounds`)
  - `ringClosed(outcomes: SuggestionOutcome[]): boolean` — at least one `completed`, and none `shown`/`accepted`
    (uses the plan's `IN_PLAN` set, `bestie.ts:648`)
  - `ladderKeys(days: ClosedDay[]): string[]`, `hoursKeys(minutes: number): string[]`
  - `interface DropContext { completedAt: Date; pillars: Pillar[]; outdoor: boolean; newForYou: boolean; earnsPoints: boolean; slug: string }`
  - `rollDrop(ctx: DropContext, earnedKeys: Set<string>, rand: () => number): string | null`
  - `interface BadgeDef { key: string; name: string; line: string; kind: 'start' | 'ladder' | 'hours' | 'surprise'; hidden: boolean }`, `BADGES: BadgeDef[]`
  - `SURPRISE_POOL: { key: string; eligible: (c: DropContext) => boolean }[]`, drafted with three entries for Ren:
    `early_bird` (Dubai hour < 8), `outside_today` (outdoor Move), `hidden_gem` (`newForYou`)

- [ ] **Step 1: Write failing tests:**
  - `gradeOf` at 0, 29 → light; 30, 89 → full; 90 → big
  - `dubaiDay splits at Dubai midnight`: `2026-12-18T19:59:00Z` → `2026-12-18`; `2026-12-18T20:00:00Z` → `2026-12-19`
  - `ringClosed needs a completion`: `['skipped','skipped']` → false; `['completed','skipped']` → true;
    `['completed','shown']` → false
  - `ladderKeys`: 7 days with 1 big → has `full_1`,`full_7`,`big_1`, not `big_7`; 6 light days → `[]`
  - `hoursKeys(599)` → `[]`; `(600)` → `['hours_10']`; `(15000)` → all five
  - `rollDrop` → null when `!earnsPoints`, when `slug==='firstbreath'`, when `rand()` ≥ `DROP_CHANCE`, when every
    eligible key is earned; else an eligible unearned key
  - every key used by `ladderKeys`, `hoursKeys`, `SURPRISE_POOL`, `hello_bestie`, `thats_me` is in `BADGES` once;
    `hours_*` and surprise badges are `hidden`
- [ ] **Step 2: Run** `npx vitest run supabase/functions/server/game.test.ts` → FAIL.
- [ ] **Step 3: Implement.** Draft names (marked `// draft: Ren to approve`): Hello, Bestie · That's me · First Full
  day · 7 / 30 / 100 Full days · First Big day · 7 / 30 Big days · 10 / 25 / 50 / 100 / 250 hours with Bestie.
- [ ] **Step 4: Run** → PASS. **Step 5: Commit** `feat(bestie): game rules`.

### Task 3: settleGame, and the ring in every plan reply

**Files:**
- Modify: `supabase/functions/server/bestie.ts` (`complete` :827, `undoCompletion` :974, `skipSuggestion`,
  `todayPlan` :708, `checkIn` :682, `swapSuggestion`, `view` :656), `supabase/functions/server/index.tsx`
  (`completeReply` :8670, `changeReply` :8617, undo :8716, today :8824, check-in :8809)
- Test: `supabase/functions/server/bestie.game.test.ts`

**Interfaces:**
- Consumes: Task 1 port, Task 2 rules.
- Produces:
  - `interface RingState { closed: boolean; grade: Grade | null }` — `grade` is the stored grade for today, or null
  - `interface BadgeView { key: string; name: string; line: string; earnedAt: string }`
  - `interface GameProgress { ring: RingState; newBadges: BadgeView[] }`
  - `settleGame(store, memberId: string, at: Date, completed: { suggestionId: string; completionId: string; ctx: DropContext } | null, rand?: () => number): Promise<GameProgress>`
  - `ringOf(store, memberId, at): Promise<RingState>` — read-only
  - The plan view returned by `checkIn`, `todayPlan`, swap and skip gains `ring: RingState`; `complete`'s and
    `undoCompletion`'s `planned` outcomes gain `game: GameProgress`; skip's outcome gains `game` too
  - `complete(..., rand?)` passes `rand` through (default `Math.random`)

`settleGame` order: (1) on a Completion: `recordRoll(suggestionId, rollDrop(...))`; only if it returns true and
the roll picked a key, award it with its `completionId`. (2) If the active plan's ring is closed **or** today
already has a closed day, `upsertClosedDay(dubaiDay(at), gradeOf(todayMinutes(today)))` (today's minutes span
every live Completion of the day, across replaced plans). (3) Award `ladderKeys(closedDays)` and
`hoursKeys(minutesSince(GAME_LAUNCH))` with `completionId: null`. (4) Return the ring (stored grade) and the keys
`awardBadges` actually inserted, through `BADGES`. On failure: log, return `{ ring: await ringOf(...) or
{closed:false, grade:null}, newBadges: [] }`, like `settle()`.

- [ ] **Step 1: Write failing tests** with the memory store:
  - `closing a 3-item 35-minute plan records a full day and awards full_1`
  - `a 10-minute plan closes as light and awards nothing`
  - `recheckin keeps and can raise the day`: close as light; check in again; complete one of three on the new plan
    with 30+ more minutes → one row, grade `full`, the new plan's ring `closed:false` with `grade:'full'`
  - `undo after close keeps the day`: close, undo → `ring.closed` false, grade unchanged, `full_1` live,
    `minutesSince` lower by the item's minutes
  - `skip can close the ring`: 2 of 3 completed, skip the third → day recorded; skipping all three → none
  - `drop is rolled once per suggestion`: `rand=()=>0` → drop; undo → drop undone; complete again → no new drop
  - `mindset tick without reflection never drops`
  - `todayPlan carries the stored ring` after a reload
  - `hours count only from GAME_LAUNCH`: 700 minutes before launch, 0 after → no `hours_10`
- [ ] **Step 2: Run** `npx vitest run supabase/functions/server/bestie.game.test.ts` → FAIL.
- [ ] **Step 3: Implement**, add `ring`/`game` to the route replies (old browsers ignore extra fields).
- [ ] **Step 4: Run** `npm test` and `bash supabase/twin/run.sh` → PASS.
- [ ] **Step 5: Commit** `feat(bestie): settle the daily game and show the ring in every plan`.

### Task 4: First breath on the server

**Files:**
- Modify: `supabase/functions/server/bestie.ts` (`context` :451, `checkIn` :204/:682, `alternatives` :734–735,
  `reflect` :989–999), `supabase/functions/server/index.tsx`
- Test: `supabase/functions/server/bestie.firstBreath.test.ts`

**Interfaces:**
- Produces:
  - `checkIn`'s `planned` outcome gains `offerFirstBreath: boolean` — true when `firstBreathOfferedAt` is null
  - `firstBreathStart(store, member, now): Promise<{ outcome: 'started' } | { outcome: 'already' } | { outcome: 'notJoined' }>` — marks offered (also called on skip, and on a Member's first Check-in when the browser says she saw it as a visitor)
  - `firstBreathDone(store, member, now, rand?): Promise<CompleteOutcome | { outcome: 'tooSoon' } | { outcome: 'notStarted' } | { outcome: 'notFound' }>` —
    needs `now − first_breath_offered_at ≥ 55 s`, an active plan today and no `firstbreath` Suggestion in it
    yet (else `notFound`); `appendSuggestion` (`pillar 'mindset'`, `is_light true`, reason "One minute with
    Bestie", current engine version), records a `tick` Completion (0 points), awards `hello_bestie`, then
    `settle()` and `settleGame()`
  - Routes `POST /make-server-a278ea32/bestie/first-breath/start` and `/done`, same auth/409/404/500 pattern as complete
- Keeping it out of the engine: inside `context()`, filter `FIRST_BREATH_SLUG` out of **the list used for picking
  only** (covers `quickFit` :592, `fill`, the quickest fallbacks :553/:595). The lookup map that `view()` uses must
  be built from the **full** catalogue in both `checkIn` and `alternatives`, or `view()` (:656–660) drops the done
  slice after a swap.
- `reflect()` refuses a Completion of `firstbreath` (`notFound`), so it can't earn the light 5 points
  (`progress.ts:23`). Undo of it works like any undo; `hello_bestie` stays.

- [ ] **Step 1: Write failing tests:** first Check-in → `offerFirstBreath: true`; after `start` → false; `done`
  before 55 s → `tooSoon`; `done` after → extra Suggestion completed, `hello_bestie` in `game.newBadges`, points
  unchanged; second `done` → `notFound`; `reflect` on it → refused; `firstbreath survives a swap` (swap another
  item, the view still has the done slice); 50 random fresh Check-ins never contain `firstbreath`; fingerprint test
  unchanged.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** `npm test` and the twin → PASS.
- [ ] **Step 5: Commit** `feat(bestie): one minute with Bestie, offered once`.

### Task 5: Profile picture and badges on the Profile (server)

**Files:** Modify `supabase/functions/server/bestie.ts` (`ProfileView` :301, `profile` :900), `index.tsx`.
Test: `supabase/functions/server/bestie.profilePhoto.test.ts`

**Interfaces:**
- Produces:
  - `ProfileView` gains `badges: BadgeView[]` (live, newest first) and `photoUrl: string | null` (signed,
    `PHOTO_URL_SECONDS`). **No hours or minutes field.**
  - `setProfilePhoto(store, photos, member, jpeg: Uint8Array, now): Promise<PhotoOutcome & { newBadges?: BadgeView[] }>` —
    `stripJpegMetadata`, `${member.id}/profile.jpg` in `bestie-photos` (overwrite), `thats_me` on the first only
  - `deleteProfilePhoto(store, photos, member): Promise<PhotoOutcome>` — `thats_me` stays
  - `todayPlan`/`profile` also return `photoUrl` for the Bestie tab's avatar (`todayPlan` adds it beside `ring`)
  - Routes `POST` / `DELETE /make-server-a278ea32/bestie/me/photo`, body and size checks as at :8732

- [ ] **Step 1: Failing tests:** upload → `photoUrl` set, `thats_me` new; second upload → no badge; delete →
  `photoUrl` null, `thats_me` still there; APP1 metadata stripped (reuse the proof tests' fixture); the profile JSON
  has no key matching `/minute|hour/i`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(bestie): profile picture and badges on the Profile`.

### Task 6: Function client

**Files:** Modify `src/app/wellness/functionClient/bestie.ts`, `index.ts`. Test: `functionClient/bestie.test.ts`

**Interfaces:**
- Produces (browser types; all new fields optional, since a function from before this ships doesn't send them):
  `Grade`, `RingState`, `BadgeView`, `GameProgress`; `DayPlan.ring?: RingState`, `DayPlan.photoUrl?: string | null`
  (or on the `TodayOutcome`, matching where Task 5 puts it); `CheckInOutcome.planned.offerFirstBreath?: boolean`;
  `game?` on complete, undo and skip outcomes; the browser's `Profile` gains `badges?` and `photoUrl?`. Methods
  `firstBreathStart()`, `firstBreathDone()` (maps server `notFound` to `gone`, as the other calls do),
  `setProfilePhoto(jpeg: Blob)`, `deleteProfilePhoto()`.

- [ ] **Step 1: Failing tests** with `createFakeTransport`: each call's method and path; `ring` and `game` pass
  through; a reply without the new fields still parses.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(bestie): client calls for the daily game`.

### Task 7: The ring on the Day screen

**Files:**
- Create: `src/app/wellness/bestie/ringView.ts`, `ringView.test.ts`, `DayRing.tsx`
- Modify: `DayScreen.tsx` (progress card :318–335, `<Tracker>` :375, `Tracker` :559–604, `Ring` :533–556),
  `dayCopy.ts` and `dayCopy.test.ts:14` (the `tracker` copy goes)

**Interfaces:**
- Consumes: `PlanItem` / `PlanPillar` (`engine.ts:37–56`; `'meetup'`, not `'meet_up'`), `RingState` (Task 6).
- Produces:
  - `interface RingSlice { id: string; pillar: PlanPillar; done: boolean }`
  - `ringView(items: PlanItem[], done: (id: string) => boolean, ring: RingState | null, isMember: boolean): { slices: RingSlice[]; doneCount: number; line: string; grade: Grade | null }`
    — the visitor `rest` item (`engine.ts:298`) is never a slice and never counts in the grade
  - Members: `closed` and `grade` come only from `ring` (the server's). Visitors: worked out in the browser with a
    copy of `gradeOf` and the thresholds, with a test that they equal the server's (cross-import, as
    `catalogueSeed.test.ts` does)

Lines (exact copy): open `"{n} of {total} done today"`, plus `" · {Grade} day so far"` when `ring.grade` is set and
the ring is open (after a re-Check-in); closed member `"Light day"` / `"Full day"` / `"Big day"`; closed visitor
`"{Grade} day · Join to keep your Full days"`; no plan → no ring (the "Plan my day" button shows).

- [ ] **Step 1: Failing tests:** 3 items, 2 done → `"2 of 3 done today"`; `swap changes slices`; `rest` is not a
  slice; member `{closed:true, grade:'big'}` → `"Big day"`; member open with `grade:'light'` → `"1 of 3 done today ·
  Light day so far"`; visitor all done, 20 minutes → `"Light day · Join to keep your Full days"`; thresholds equal
  the server's.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** `DayRing` (SVG, one arc per slice by Pillar colour; closed
  light = soft colour, full = full colour, big = gold; her profile photo, when set, in the centre). It replaces the
  progress card at the top; delete `Tracker` and `Ring`. Keep `tracker.ts` (visitor path, `WeeklyRecap`).
- [ ] **Step 4: Run** `npm test` → PASS. In the preview: member and visitor, swap, undo, skip.
- [ ] **Step 5: Commit** `feat(bestie): today's plan as a graded ring`.

### Task 8: The first-breath minute in the browser

**Files:**
- Create: `src/app/wellness/bestie/firstBreath.ts`, `firstBreath.test.ts`, `FirstBreath.tsx`
- Modify: `InputScreen.tsx` (submit :103–124; it discards the Check-in reply today, :118–122), `DayScreen.tsx`
  (`saveToday` effect :222–226), `serverPlan.ts` (:43)

**Interfaces:**
- Produces:
  - `FIRST_BREATH_SECONDS = 60`, `VISITOR_KEY = 'wb_first_breath_v1'`
  - `shouldOfferFirstBreath(v: { isMember: boolean; offerFromServer?: boolean; visitorSeen: boolean }): boolean` —
    member: `offerFromServer === true && !visitorSeen`; visitor: `!visitorSeen`
  - `breathPhase(elapsedMs: number): { phase: 'in' | 'hold' | 'out'; secondsLeft: number }` — 4 s in, 2 s hold, 4 s out
  - `withFirstBreath(items: PlanItem[], doneToday: boolean): PlanItem[]` — visitor only: appends a full `PlanItem`
    (`id 'firstbreath'`, `pillar 'mindset'`, `label 'One minute with Bestie'`, `venue`/`reason`/`priceLabel` as for a
    free Mindset item, `cost 0`, `minutes 0`, `links []`), so its slice shows and its minute stays out of the grade
  - `<FirstBreath onDone onSkip />` — full-screen sheet, "Take one minute with me", a circle following
    `breathPhase` (still circle and the phase word under reduced motion), "Skip" always visible
- `fromServerPlan` sets `needsReflection: false` for `firstbreath`.

Flow: `InputScreen` keeps the Check-in reply. Member with `offerFirstBreath` and `VISITOR_KEY` set → call
`firstBreathStart()` silently and don't show it (she saw it as a visitor). Member with the offer and no key →
show the sheet before navigating; `firstBreathStart()` on open; on done `firstBreathDone()`, and pass the returned
`game` to the Day screen in navigate state (`justPlanned` pattern) for the moment queue. Visitor → set
`VISITOR_KEY` on open; on done, `withFirstBreath` is applied **before** the `saveToday` effect runs, so the tick isn't
wiped and done never exceeds total.

- [ ] **Step 1: Failing tests:** the four `shouldOfferFirstBreath` cases; `breathPhase(0)` is `in` with 60 left,
  `(4500)` is `hold`, `(60000)` 0 left; `withFirstBreath(items, true)` adds one 0-minute item with every `PlanItem`
  field, `(items, false)` returns `items`; `fromServerPlan` marks it `needsReflection: false`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** The words are drafts for Ren.
- [ ] **Step 4: Run** `npm test` → PASS. In the preview: member first Check-in shows it once; skip; done lands with
  one slice full and the moment; visitor sees it once; a visitor who then Joins isn't offered it again.
- [ ] **Step 5: Commit** `feat(bestie): one minute with Bestie on day one`.

### Task 9: Moments

**Files:**
- Create: `src/app/wellness/bestie/momentQueue.ts`, `momentQueue.test.ts`, `GameMoment.tsx`
- Modify: `DayScreen.tsx` (`showProgress` :129–133, `StatusMoment` :962–987, render :373), `src/styles/wellness.css` (Motion section)

**Interfaces:**
- Consumes: `Progress` (existing), `GameProgress` (Task 6).
- Produces:
  - `type Moment = { kind: 'ring'; grade: Grade } | { kind: 'badge'; badge: BadgeView } | { kind: 'level'; pillar: Pillar; level: number } | { kind: 'status'; status: StatusView }`
  - `momentsFrom(p: Progress | null, g: GameProgress | null, wasClosed: boolean): Moment[]` — order: ring (only when
    `g.ring.closed && !wasClosed`), level-ups, status, badges
  - `MOMENT_MS = 1500`
  - `<GameMoment queue onEmpty />` — one at a time, auto-advances after `MOMENT_MS`, a tap advances; `status` keeps
    today's `StatusMoment` content (share) and doesn't auto-advance

- [ ] **Step 1: Failing tests:** ordering; empty → `[]`; no ring moment when it was already closed; a level-up is a
  moment, no longer the inline `levelUpLine` note.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** with transform/opacity only; a `wb-moment` class with a fallback
  in the existing reduced-motion block.
- [ ] **Step 4: Run** `npm test` (incl. `design/motion.test.ts`) → PASS. Preview: close a ring with a level-up; reduced motion.
- [ ] **Step 5: Commit** `feat(bestie): moments for the ring, badges and growth`.

### Task 10: Profile page: picture and badges

**Files:**
- Create: `src/app/wellness/profile/badgesView.ts`, `badgesView.test.ts`, `Badges.tsx`, `ProfilePhoto.tsx`
- Modify: `MemberProfilePage.tsx` (Status `h1` :70, streak :74–79), `src/app/wellness/bestie/photo.ts`

**Interfaces:**
- Consumes: `Profile.badges`, `Profile.photoUrl`, `setProfilePhoto`, `deleteProfilePhoto`, `toCleanJpeg`.
- Produces:
  - `badgeShelf(earned: BadgeView[], ladder: string[]): { earned: BadgeView[]; nextLocked: string[] }` — next
    unearned step of the Full and Big ladders only; hidden badges never appear unearned
  - `LADDER_KEYS` in the browser (`full_1…full_100`, `big_1…big_30`), with a test that they match the server's
    `BADGES`; badge names come from the server's `BadgeView`, the locked outlines use the same draft names
  - `squareCrop(width: number, height: number): { sx: number; sy: number; side: number }` in `photo.ts`, and
    `toCleanSquareJpeg(file: Blob, side = 800): Promise<Blob | null>` using it (centre crop)

Layout: round photo with "Add photo" / "Change" / "Remove" beside the Status `h1`; a "Badges" row under the streak
line, before the spider chart card.

- [ ] **Step 1: Failing tests:** no badges → `nextLocked` `['full_1','big_1']`; with `full_1`,`full_7` → `full_30`
  next; hidden keys never in `nextLocked`; keys match the server; `squareCrop(1600,1200)` → `{sx:200, sy:0, side:1200}`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** `npm test` → PASS. Preview: add, change,
  remove; "That's me" moment on the first upload; the avatar on the Bestie tab.
- [ ] **Step 5: Commit** `feat(profile): profile picture and badge shelf`.

### Task 11: Admin metrics

**Files:** Modify `supabase/functions/admin/overviewQuery.ts`, `overview.ts`, `supabase/tests/admin_overview.test.sql`,
`src/app/wellness/functionClient/admin.ts`, `src/app/admin/OverviewScreen.tsx`

**Interfaces:**
- Produces: `Overview` gains `ringsToday: { light: number; full: number; big: number }`, `firstBreath: { offered:
  number; done: number }` (Members joined in the last 30 days), `returning: { before: Cohort; after: Cohort }` with
  `Cohort = { joined: number; day2: number; day7: number }`, split at the launch date (passed in from
  `GAME_LAUNCH`). Day-2 = a Check-in on the Dubai day after joining; day-7 = on day 7. Members joined under 7 days
  ago are left out of `day7`'s base.

- [ ] **Step 1: Failing tests:** extend `admin_overview.test.sql` with fixtures per field; `overviewQuery.test.ts`
  keeps the SQL identical.
- [ ] **Step 2: Run** the twin and `npm test` → FAIL. **Step 3: Implement** the SQL and three cards.
- [ ] **Step 4: Run** → PASS. **Step 5: Commit** `feat(admin): daily game numbers`.

### Task 12: Release gate (not code)

- [ ] Ren approves the badge names and lines, the surprise pool (about 8 entries; add the extra ones to
  `SURPRISE_POOL` with tests as in Task 2) and the first-breath words. Ask through the Bestie workspace.
- [ ] A drawing exists for every badge.
- [ ] Set `GAME_LAUNCH` to the release date.
- [ ] Staging first (`new.oriri.me`), on a real iPhone: first Check-in, ring closing light and full, undo, skip, a
  second Check-in, profile photo, reduced motion on.
- [ ] www only with Khairul's go (push, PR, the live migration and the deploy are his calls).
