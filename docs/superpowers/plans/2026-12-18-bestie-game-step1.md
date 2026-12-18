# Bestie game, step 1 (the daily game) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give Bestie a daily game: a graded ring of today's plan, a first-breath minute on day one, badges
(ladders, silent hours milestones, surprise drops), a profile picture, and short moments for the big events.

**Architecture:** The server decides everything. A pure rules module (`game.ts`) grades days and picks badges;
`settleGame()` runs after every Completion and undo (like `settle()` does for Levels) and writes three new
tables through the existing `BestieStore` port. The browser shows the ring from the plan it already has, queues
moments from the `game` field the server returns, and keeps a browser-only ring for visitors.

**Tech Stack:** React + TypeScript (Vite), Tailwind and `src/styles/wellness.css`, Hono edge function on Supabase
(`supabase/functions/server`), Postgres migrations, Vitest (`npm test`) for browser and server, SQL twin tests
(`bash supabase/twin/run.sh`).

**Spec:** `docs/superpowers/specs/2026-12-18-bestie-game-design.md` (section "Step 1 in detail"). Decision: DEC-064.

## Global Constraints

- Grades by minutes completed that Dubai day: **Light** < 30, **Full** 30–89, **Big** ≥ 90.
- Ladders: Full day ×1, ×7, ×30, ×100 (count Full **and** Big days); Big day ×1, ×7, ×30.
- Hours milestones: 10, 25, 50, 100, 250 hours. The total is **never** sent to the Member's browser.
- Surprise drop chance: **1 in 8**, one roll per Suggestion per Dubai day, only for Completions that earn points,
  never for `firstbreath`; each surprise badge can drop once; an undo takes its drop back.
- A day is recorded once per Dubai day; its grade only goes up; undo never lowers the count or grade or takes a
  badge back (except a surprise drop made by the undone Completion). Undone minutes leave the hours total.
- `firstbreath` minutes count toward neither the grade nor the hours. Offered once to any Member never offered it.
- Full days and badges never change points, Levels or Status.
- Moments: at most ~1.5 s, tap to dismiss, a still card under reduced motion (`reducedMotion()`, wellness.css rules).
- Badge names are drafts until Ren approves them (release gate, Task 12). No badge is shipped without a name,
  a drawing and a one-line "how earned".
- All days are Dubai days (`Asia/Dubai`). Nothing is built until Khairul starts it (DEC-059).

## Review Focus

1. **Second Check-in after the ring closed** → the day stays recorded at its grade; the new plan's ring shows open
   slices; no second day is counted. (Task 3 test `recheckin keeps the closed day`.)
2. **Undo right after the ring closes** → ring reopens on screen, count and ladder badges stay, the hours total
   drops by that item's minutes. (Task 3 test `undo after close keeps the day`.)
3. **A Completion just before and just after Dubai midnight** → minutes go to the right day. (Task 2 test
   `dubaiDay splits at Dubai midnight`.)
4. **Two quick taps completing two Suggestions at once** → no badge is awarded twice. (Task 1 SQL twin
   `member_badges_one_live` and Task 3 test `same badge twice is one row`.)
5. **A swap after some slices are done** → the ring re-counts against the plan as it is now. (Task 7 test
   `swap changes slices`.)

---

## File Structure

| File | Responsibility |
|---|---|
| `supabase/migrations/20261218000100_bestie_daily_game.sql` | New tables and columns, `firstbreath` item |
| `supabase/functions/server/game.ts` (+ `game.test.ts`) | Pure rules: grades, ladders, hours, drops, badge catalogue |
| `supabase/functions/server/bestie.ts` | `settleGame`, first breath, profile photo, extended outcomes, store port |
| `supabase/functions/server/index.tsx` | Postgres store methods and routes |
| `supabase/tests/daily_game_store.test.sql` | SQL twin for the new store SQL |
| `src/app/wellness/functionClient/bestie.ts` | New calls and types |
| `src/app/wellness/bestie/ringView.ts` (+ test), `DayRing.tsx` | Ring view and component (replaces Tracker card) |
| `src/app/wellness/bestie/FirstBreath.tsx`, `firstBreath.ts` (+ test) | The one-minute breath |
| `src/app/wellness/bestie/GameMoment.tsx`, `momentQueue.ts` (+ test) | Moments queue |
| `src/app/wellness/profile/Badges.tsx`, `badgesView.ts` (+ test), `ProfilePhoto.tsx` | Profile additions |
| `supabase/functions/admin/overview.ts`, `overviewQuery.ts`, `src/app/admin/OverviewScreen.tsx` | Admin metrics |

---

### Task 1: Schema and store port

**Files:**
- Create: `supabase/migrations/20261218000100_bestie_daily_game.sql`
- Create: `supabase/tests/daily_game_store.test.sql`
- Modify: `supabase/functions/server/bestie.ts` (`BestieStore` at :170, `createMemoryBestieStore` at :1066)
- Modify: `supabase/functions/server/catalogueSeed.ts`
- Test: `supabase/functions/server/bestie.game.store.test.ts`

**Interfaces:**
- Produces (in `bestie.ts`):
  - `type Grade = 'light' | 'full' | 'big'`
  - `interface ClosedDay { day: string /* YYYY-MM-DD Dubai */; grade: Grade }`
  - `interface EarnedBadge { key: string; earnedAt: string; completionId: string | null }`
  - `BestieStore` gains:
    - `closedDays(memberId: string): Promise<ClosedDay[]>`
    - `upsertClosedDay(memberId: string, day: string, grade: Grade, at: Date): Promise<void>` — inserts, or raises the grade only if higher
    - `badges(memberId: string): Promise<EarnedBadge[]>` — live only
    - `awardBadges(memberId: string, awards: { key: string; completionId: string | null }[], at: Date): Promise<string[]>` — returns keys actually inserted (skips ones already live)
    - `dropRolled(suggestionId: string): Promise<boolean>`
    - `recordRoll(suggestionId: string, badgeKey: string | null, at: Date): Promise<void>`
    - `undoDrop(completionId: string, at: Date): Promise<void>` — sets `undone_at` on badges with that `completion_id`
    - `liveMinutes(memberId: string, from: Date, to: Date): Promise<number>` and `lifetimeMinutes(memberId: string): Promise<number>` — sum of `duration_min` over live completions, excluding slug `firstbreath`
    - `firstBreathOfferedAt(memberId): Promise<string | null>`, `markFirstBreathOffered(memberId, at): Promise<void>`
    - `profilePhotoPath(memberId): Promise<string | null>`, `setProfilePhotoPath(memberId, path: string | null): Promise<void>`
- Produces (in `catalogueSeed.ts`): `FIRST_BREATH_SLUG = 'firstbreath'` and `FIRST_BREATH_ITEM: SeedItem` (Mindset, light, 1 min, cost 0, all energies, goals `{recharge,unwind,focus}`, not fallback). **Not** in `QUICK_SEED` or `CATALOGUE_SEED` (keeps the length-6 and slug tests and the engine fingerprint unchanged); the memory store adds it to its catalogue separately.

- [ ] **Step 1: Write the migration.** Tables (RLS on, no policies, service_role only, the post-12-01 pattern):
  - `bestie.closed_days(member_id uuid references bestie.members, day date, grade text check (grade in ('light','full','big')), closed_at timestamptz, primary key (member_id, day))`
  - `bestie.member_badges(id uuid pk default gen_random_uuid(), member_id, badge_key text not null, completion_id uuid null references bestie.completions, earned_at timestamptz, undone_at timestamptz null)`, unique index `member_badges_one_live` on `(member_id, badge_key) where undone_at is null`
  - `bestie.drop_rolls(suggestion_id uuid primary key references bestie.suggestions, badge_key text null, rolled_at timestamptz)`
  - `alter table bestie.members add column first_breath_offered_at timestamptz, add column photo_path text`
  - Insert the `firstbreath` catalogue item from `FIRST_BREATH_ITEM`, approved, and generated by a `firstBreathSql()` helper the test compares against (same pattern as `quickSeedSql()`).
- [ ] **Step 2: Write the SQL twin** `daily_game_store.test.sql` replaying the Postgres SQL from Task 3 Step 3: upsert keeps the higher grade (`full` then `light` → `full`; `full` then `big` → `big`), a second live `badge_key` insert is skipped, `undoDrop` frees the key for a later award, `liveMinutes` excludes undone and `firstbreath`.
- [ ] **Step 3: Write failing memory-store tests** in `bestie.game.store.test.ts`: the same four behaviours as Step 2 against `createMemoryBestieStore`, plus `catalogueSeed migration contains firstBreathSql()`.
- [ ] **Step 4: Run** `npx vitest run supabase/functions/server/bestie.game.store.test.ts` → FAIL.
- [ ] **Step 5: Implement** the port methods on the memory store and `firstBreathSql()`.
- [ ] **Step 6: Run** `npm test` → PASS (existing seed and fingerprint tests unchanged). Run `bash supabase/twin/run.sh` → PASS.
- [ ] **Step 7: Commit** `feat(bestie): daily game tables and store port`.

### Task 2: Pure game rules

**Files:**
- Create: `supabase/functions/server/game.ts`, `supabase/functions/server/game.test.ts`

**Interfaces:**
- Produces:
  - `GRADE_FULL_AT = 30`, `GRADE_BIG_AT = 90`, `DROP_CHANCE = 1 / 8`, `HOURS_MILESTONES = [10, 25, 50, 100, 250]`
  - `gradeOf(minutes: number): Grade`
  - `dubaiDay(at: Date): string` — `YYYY-MM-DD` in Dubai (export; reuse `proof.ts` `dubaiDayBounds` for bounds)
  - `ringClosed(suggestions: { outcome: string }[]): boolean` — true when the active plan has ≥ 1 Suggestion and every one not `swapped`/`not_picked`/`skipped` is `completed`
  - `ladderKeys(days: ClosedDay[]): string[]` — `full_1|full_7|full_30|full_100` from Full+Big count, `big_1|big_7|big_30` from Big count
  - `hoursKeys(lifetimeMinutes: number): string[]` — `hours_10` … `hours_250`
  - `interface DropContext { completedAt: Date; pillars: Pillar[]; outdoor: boolean; newForYou: boolean; earnsPoints: boolean; slug: string }`
  - `rollDrop(ctx: DropContext, earnedKeys: Set<string>, rand: () => number): string | null`
  - `interface BadgeDef { key: string; name: string; line: string; kind: 'start' | 'ladder' | 'hours' | 'surprise'; hidden: boolean }` and `BADGES: BadgeDef[]`
  - `SURPRISE_POOL: { key: string; eligible: (c: DropContext) => boolean }[]`, drafted with three entries for Ren to rename and extend: `early_bird` (Dubai hour < 8), `outside_today` (outdoor Move), `hidden_gem` (`newForYou`)

- [ ] **Step 1: Write failing tests:**
  - `gradeOf(0)==='light'`, `gradeOf(29)==='light'`, `gradeOf(30)==='full'`, `gradeOf(89)==='full'`, `gradeOf(90)==='big'`
  - `dubaiDay splits at Dubai midnight`: `2026-12-18T19:59:00Z` → `2026-12-18`, `2026-12-18T20:00:00Z` → `2026-12-19`
  - `ladderKeys`: 7 days of which 1 big → contains `full_1`,`full_7`,`big_1`, not `big_7`; 6 light days → `[]`
  - `hoursKeys(599)` → `[]`; `hoursKeys(600)` → `['hours_10']`; `hoursKeys(15000)` → all five
  - `rollDrop` returns `null` when `!earnsPoints`, when `slug==='firstbreath'`, when `rand()` ≥ `DROP_CHANCE`, and when every eligible key is in `earnedKeys`; returns an eligible unearned key otherwise
  - `ringClosed([])===false`; swapped and skipped rows don't block closing
  - every `BADGES` key used by `ladderKeys`, `hoursKeys`, `SURPRISE_POOL`, `hello_bestie`, `thats_me` exists exactly once; `hours_*` and `surprise` are `hidden`
- [ ] **Step 2: Run** `npx vitest run supabase/functions/server/game.test.ts` → FAIL.
- [ ] **Step 3: Implement** the functions above. Draft badge names (marked `// draft: Ren to approve`): Hello, Bestie · That's me · First Full day · 7 / 30 / 100 Full days · First Big day · 7 / 30 Big days · 10 / 25 / 50 / 100 / 250 hours with Bestie.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(bestie): game rules`.

### Task 3: settleGame on Completion and undo

**Files:**
- Modify: `supabase/functions/server/bestie.ts` (`complete` :827, `undoCompletion` :974, `CompleteOutcome`, `UndoOutcome`)
- Modify: `supabase/functions/server/index.tsx` (`postgresBestieStore` :8257, `completeReply` :8670, undo route :8716)
- Test: `supabase/functions/server/bestie.game.test.ts`

**Interfaces:**
- Consumes: Task 1 port, Task 2 rules.
- Produces:
  - `interface BadgeView { key: string; name: string; line: string; earnedAt: string }`
  - `interface GameProgress { ring: { closed: boolean; grade: Grade | null }; newBadges: BadgeView[] }`
  - `settleGame(store, photos, memberId: string, at: Date, completed: { completionId: string; suggestionId: string; ctx: DropContext } | null, rand?: () => number): Promise<GameProgress>` — `completed` is null on undo
  - `CompleteOutcome` `planned` and `UndoOutcome` `planned` gain `game: GameProgress`
  - `complete(..., rand?: () => number)` passes `rand` through (tests inject it; default `Math.random`)

`settleGame` order: (1) on a Completion, if `!dropRolled(suggestionId)`: roll and `recordRoll`; award the drop with its `completionId`. On undo: `undoDrop(completionId)` (called from `undoCompletion` before `settleGame`). (2) If the active plan's ring is closed, `upsertClosedDay(dubaiDay(at), gradeOf(liveMinutes(today)))`. (3) Award `ladderKeys(closedDays)` and `hoursKeys(lifetimeMinutes)` with `completionId: null`. (4) Return the ring state and the keys `awardBadges` actually inserted, mapped through `BADGES`. A failure returns `{ ring: {closed:false, grade:null}, newBadges: [] }` and logs, like `settle()`.

- [ ] **Step 1: Write failing tests** against the memory store:
  - `closing a 3-item 35-minute plan records a full day and awards full_1`
  - `a 10-minute plan closes as light and awards nothing`
  - `recheckin keeps the closed day`: close, check in again, complete one item of the new plan → still one `closed_days` row, grade not lowered
  - `undo after close keeps the day`: close, undo → ring `closed:false`, `closedDays` unchanged, `full_1` still live, `lifetimeMinutes` lower by the item's minutes
  - `grade rises with more minutes the same day`: light at close, then more completions on a new plan → `full`
  - `drop is rolled once per suggestion`: `rand=()=>0` completes → drop; undo → drop undone; complete again → no drop, still one `drop_rolls` row
  - `mindset tick without reflection never drops` and `firstbreath never drops`
  - `same badge twice is one row`: two `awardBadges` with `full_1` → one live row, second returns `[]`
  - `hours_10 arrives at 600 minutes and is hidden from progress until then`
- [ ] **Step 2: Run** `npx vitest run supabase/functions/server/bestie.game.test.ts` → FAIL.
- [ ] **Step 3: Implement** `settleGame`, wire into `complete` and `undoCompletion`, add the Postgres store methods (SQL mirrored in the Task 1 twin), and add `game` to `completeReply` and the undo reply. Old browsers ignore the extra field.
- [ ] **Step 4: Run** `npm test` and `bash supabase/twin/run.sh` → PASS.
- [ ] **Step 5: Commit** `feat(bestie): settle the daily game on every Completion and undo`.

### Task 4: First breath on the server

**Files:**
- Modify: `supabase/functions/server/bestie.ts`, `supabase/functions/server/index.tsx`
- Test: `supabase/functions/server/bestie.firstBreath.test.ts`

**Interfaces:**
- Produces:
  - `CheckInOutcome` `planned` gains `offerFirstBreath: boolean` — true when `firstBreathOfferedAt` is null
  - `firstBreathStart(store, member, now): Promise<{ outcome: 'started' } | { outcome: 'already' } | NotJoined>` — marks offered (also called when she skips)
  - `firstBreathDone(store, photos, member, now, rand?): Promise<CompleteOutcome | { outcome: 'tooSoon' } | { outcome: 'notStarted' }>` — requires `now − first_breath_offered_at ≥ 55 s` and an active plan today; appends a `firstbreath` Suggestion (`pillar 'mindset'`, `is_light true`, reason "One minute with Bestie", current engine version) via a new store method `appendSuggestion(planId, s: NewSuggestion)`, records a `tick` Completion (0 points under DEC-052), awards `hello_bestie`, then `settle()` and `settleGame()`
  - Routes: `POST /make-server-a278ea32/bestie/first-breath/start`, `POST /make-server-a278ea32/bestie/first-breath/done`, same auth/409/500 pattern as the complete route
- The engine never picks `firstbreath`: `checkIn` filters `slug === FIRST_BREATH_SLUG` out of `store.catalogue()` before `context` (covers `quickFit`, `fill` and the quickest fallbacks); the fingerprint test stays green with no version bump.

- [ ] **Step 1: Write failing tests:** first Check-in → `offerFirstBreath: true`; after `start` → next Check-in `false`; `done` before 55 s → `tooSoon`; `done` after → plan has the extra Suggestion completed, `hello_bestie` in `game.newBadges`, points unchanged; `done` twice → second is `gone`; a fresh member's `checkIn` never contains `firstbreath` (run 50 random check-ins).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** `npm test` and the twin → PASS.
- [ ] **Step 5: Commit** `feat(bestie): one minute with Bestie, offered once`.

### Task 5: Profile picture and badges on the Profile (server)

**Files:**
- Modify: `supabase/functions/server/bestie.ts` (`profile` :900), `supabase/functions/server/index.tsx`
- Test: `supabase/functions/server/bestie.profilePhoto.test.ts`

**Interfaces:**
- Produces:
  - `Profile` gains `badges: BadgeView[]` (live, newest first) and `photoUrl: string | null` (signed, `PHOTO_URL_SECONDS`). **No hours field.**
  - `setProfilePhoto(store, photos, member, jpeg: Uint8Array, now): Promise<PhotoOutcome & { newBadges?: BadgeView[] }>` — `stripJpegMetadata`, stores at `${member.id}/profile.jpg` in `bestie-photos` (overwrite), awards `thats_me` on the first one only
  - `deleteProfilePhoto(store, photos, member)` — removes the file and clears the path; `thats_me` stays
  - Routes: `POST` / `DELETE /make-server-a278ea32/bestie/me/photo`, body and size checks as the Completion photo route (:8732)

- [ ] **Step 1: Write failing tests:** upload → `photoUrl` set, `thats_me` new; second upload → no new badge; delete → `photoUrl` null, `thats_me` still in `badges`; metadata is stripped (reuse the APP1 fixture from the proof tests); `profile` JSON has no key containing `minute` or `hour`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(bestie): profile picture and badges on the Profile`.

### Task 6: Function client

**Files:**
- Modify: `src/app/wellness/functionClient/bestie.ts`, `src/app/wellness/functionClient/index.ts`
- Test: `src/app/wellness/functionClient/bestie.test.ts`

**Interfaces:**
- Produces (browser mirror of Tasks 3–5): types `Grade`, `BadgeView`, `GameProgress`; `CheckInOutcome.planned.offerFirstBreath?: boolean`; `CompleteOutcome.planned.game?` and `UndoOutcome.planned.game?`; `Profile.badges?` and `Profile.photoUrl?` (optional: a function from before this ships doesn't send them); methods `firstBreathStart()`, `firstBreathDone()`, `setProfilePhoto(jpeg: Blob)`, `deleteProfilePhoto()`, mapping 401/404/409 with `changeError` as the other calls do.

- [ ] **Step 1: Failing tests** with `createFakeTransport`: each new call hits the right method and path; `game` passes through on complete; a reply without `game`/`badges`/`photoUrl` still parses.
- [ ] **Step 2: Run** `npx vitest run src/app/wellness/functionClient/bestie.test.ts` → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(bestie): client calls for the daily game`.

### Task 7: The ring on the Day screen

**Files:**
- Create: `src/app/wellness/bestie/ringView.ts`, `ringView.test.ts`, `DayRing.tsx`
- Modify: `src/app/wellness/bestie/DayScreen.tsx` (progress card :318–335, `<Tracker>` :375, `Tracker` :559–604, `Ring` :533–556), `dayCopy.ts` (`tracker` copy)

**Interfaces:**
- Consumes: `PlanItem` from `serverPlan.ts`, `GameProgress` (Task 6).
- Produces:
  - `interface RingSlice { id: string; pillar: Pillar; done: boolean }`
  - `ringView(items: PlanItem[], done: (id: string) => boolean, game: GameProgress['ring'] | null, isMember: boolean): { slices: RingSlice[]; doneCount: number; line: string; grade: Grade | null }`
  - `GRADE_FULL_AT`/`GRADE_BIG_AT` and `gradeOf` duplicated in `ringView.ts` for visitors, with a test that they equal the server's (import both, as `catalogueSeed.test.ts` does across the boundary)

Lines (exact copy): open `"{n} of {total} done today"`; closed member `"Light day"` / `"Full day"` / `"Big day"`; closed visitor `"{Grade} day · Join to keep your Full days"`; no plan → no ring (the existing "Plan my day" button shows).

- [ ] **Step 1: Failing tests** in `ringView.test.ts`: 3 items, 2 done → `"2 of 3 done today"`; `swap changes slices` (replace one item id → its slice resets); a two-Pillar item is one slice with its first Pillar; member closed with `{closed:true, grade:'big'}` → `"Big day"`; visitor all done with 20 minutes → `"Light day · Join to keep your Full days"`; grade constants equal the server's.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** `ringView` and `DayRing` (SVG, one arc per slice coloured by Pillar; light/full/big closed styles: soft colour, full colour, gold; slices fill with `wb-meter`-style transitions). Put `DayRing` at the top of the Day screen in place of the progress card, and delete the `Tracker` and `Ring` components and the `tracker` copy. Keep `tracker.ts` (still used by the visitor path and `WeeklyRecap`).
- [ ] **Step 4: Run** `npm test` → PASS. Check in the preview: member and visitor plans, swap, undo.
- [ ] **Step 5: Commit** `feat(bestie): today's plan as a graded ring`.

### Task 8: The first-breath minute in the browser

**Files:**
- Create: `src/app/wellness/bestie/firstBreath.ts`, `firstBreath.test.ts`, `FirstBreath.tsx`
- Modify: `src/app/wellness/bestie/InputScreen.tsx` (submit :103–124), `DayScreen.tsx`

**Interfaces:**
- Produces:
  - `FIRST_BREATH_SECONDS = 60`, `VISITOR_KEY = 'wb_first_breath_v1'`
  - `shouldOfferFirstBreath(v: { isMember: boolean; offerFromServer?: boolean; visitorSeen: boolean }): boolean`
  - `breathPhase(elapsedMs: number): { phase: 'in' | 'hold' | 'out'; secondsLeft: number }` — 4 s in, 2 s hold, 4 s out, repeating
  - `withFirstBreath(items: PlanItem[], doneToday: boolean): PlanItem[]` — for visitors: when the minute was done
    today, appends `{ id: 'firstbreath', title: 'One minute with Bestie', pillars: ['mindset'], minutes: 0, … }`
    so `ringView` shows its slice; `minutes: 0` keeps it out of the visitor's grade
  - `<FirstBreath onDone={() => void} onSkip={() => void} />` — full-screen sheet: title "Take one minute with me", a circle that grows and shrinks with `breathPhase` (still circle plus the phase word under reduced motion), "Skip" always visible

Flow: after a Check-in, if `shouldOfferFirstBreath` → show the sheet before navigating to `/plan/day`. Member: call `firstBreathStart()` when it opens; on done, `firstBreathDone()` and pass the returned `game` to the moment queue (Task 9). Visitor: set `VISITOR_KEY` when it opens; on done, add a local done item `firstbreath` to today's visitor plan through `tracker.setDone`, so its slice is filled.

- [ ] **Step 1: Failing tests:** member with `offerFromServer:true` → true; member with false/undefined → false; visitor with `visitorSeen` → false; `breathPhase(0)` is `in` with 60 left; `breathPhase(4500)` is `hold`; `breathPhase(60000)` has 0 left; `withFirstBreath(items, true)` adds one slice with 0 minutes, `withFirstBreath(items, false)` returns `items` unchanged.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** The words of the minute are drafts marked for Ren.
- [ ] **Step 4: Run** `npm test` → PASS. In the preview: a member's first Check-in shows it once; skip works; done lands on the plan with one slice full.
- [ ] **Step 5: Commit** `feat(bestie): one minute with Bestie on day one`.

### Task 9: Moments

**Files:**
- Create: `src/app/wellness/bestie/momentQueue.ts`, `momentQueue.test.ts`, `GameMoment.tsx`
- Modify: `src/app/wellness/bestie/DayScreen.tsx` (`showProgress` :129–133, `StatusMoment` :962–987, render :373), `src/styles/wellness.css` (Motion section)

**Interfaces:**
- Consumes: `Progress` (existing), `GameProgress` (Task 6).
- Produces:
  - `type Moment = { kind: 'ring'; grade: Grade } | { kind: 'badge'; badge: BadgeView } | { kind: 'level'; pillar: Pillar; level: number } | { kind: 'status'; status: StatusView }`
  - `momentsFrom(p: Progress | null, g: GameProgress | null): Moment[]` — order: ring, level-ups, status, badges
  - `MOMENT_MS = 1500`
  - `<GameMoment queue={Moment[]} onEmpty={() => void} />` — shows one at a time, auto-advances after `MOMENT_MS`, a tap advances; the `status` moment keeps today's `StatusMoment` content (share button) and does not auto-advance

- [ ] **Step 1: Failing tests:** ordering; empty inputs → `[]`; a level-up no longer produces the inline `levelUpLine` note (it becomes a moment).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** Use transform/opacity only (wellness.css rule); add a `wb-moment` class with a reduced-motion fallback in the existing `@media (prefers-reduced-motion: reduce)` block.
- [ ] **Step 4: Run** `npm test` (incl. `design/motion.test.ts`) → PASS. In the preview: close a ring with a level-up, check the order and the reduced-motion still card.
- [ ] **Step 5: Commit** `feat(bestie): moments for the ring, badges and growth`.

### Task 10: Profile page: picture and badges

**Files:**
- Create: `src/app/wellness/profile/badgesView.ts`, `badgesView.test.ts`, `Badges.tsx`, `ProfilePhoto.tsx`
- Modify: `src/app/wellness/profile/MemberProfilePage.tsx` (Status `h1` :70, streak :74–79)

**Interfaces:**
- Consumes: `Profile.badges`, `Profile.photoUrl`, `setProfilePhoto`, `deleteProfilePhoto`, `toCleanJpeg` (`bestie/photo.ts`).
- Produces:
  - `badgeShelf(earned: BadgeView[], defs: { key: string; kind: string; hidden: boolean }[]): { earned: BadgeView[]; nextLocked: string[] }` — `nextLocked` is the next unearned step of the Full day ladder and of the Big day ladder only; hidden badges never appear unearned
  - The browser keeps a copy of the non-hidden badge keys and order (`full_1…full_100`, `big_1…big_30`), with a test that they match the server's `BADGES`

Layout: profile photo (round, with "Add photo" / "Change" / "Remove") next to the Status `h1`; a "Badges" row directly under the streak line, before the spider chart card. Upload goes through `toCleanJpeg`, cropped square in the browser.

- [ ] **Step 1: Failing tests:** no badges → `nextLocked` is `['full_1','big_1']`; with `full_1` and `full_7` → next Full is `full_30`; `hours_10` and surprise keys never appear in `nextLocked`; key lists match the server.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** `npm test` → PASS. In the preview: add, change and remove a photo; "That's me" moment on the first upload.
- [ ] **Step 5: Commit** `feat(profile): profile picture and badge shelf`.

### Task 11: Admin metrics

**Files:**
- Modify: `supabase/functions/admin/overviewQuery.ts`, `supabase/functions/admin/overview.ts`, `supabase/tests/admin_overview.test.sql`, `src/app/wellness/functionClient/admin.ts`, `src/app/admin/OverviewScreen.tsx`

**Interfaces:**
- Produces: `Overview` gains `ringsToday: { light: number; full: number; big: number }`, `firstBreath: { offered: number; done: number }` (Members joined in the last 30 days), and `returning: { before: Cohort; after: Cohort }` where `Cohort = { joined: number; day2: number; day7: number }`, split at `GAME_LAUNCH` (a date constant in `overview.ts`, set on release). Day-2 = a Check-in on the Dubai day after joining; day-7 = a Check-in on day 7 after joining. Members joined fewer than 7 days ago are left out of `day7`'s base.

- [ ] **Step 1: Failing tests:** extend `admin_overview.test.sql` with fixtures for each field; `overviewQuery.test.ts` still passes (SQL identical).
- [ ] **Step 2: Run** twin and `npm test` → FAIL. **Step 3: Implement** the SQL and three cards on `OverviewScreen`.
- [ ] **Step 4: Run** → PASS. **Step 5: Commit** `feat(admin): daily game numbers`.

### Task 12: Release gate (not code)

- [ ] Ren approves the badge names and lines (Task 2), the surprise pool (about 8 entries; add the extra ones to `SURPRISE_POOL` with tests as in Task 2), and the first-breath words (Task 8). Ask through the Bestie workspace.
- [ ] Badge drawings exist for every non-hidden badge and every hidden one.
- [ ] Set `GAME_LAUNCH` to the release date.
- [ ] Staging first (`new.oriri.me`), checked on a real iPhone: first Check-in, ring closing light and full, undo, a second Check-in, profile photo, reduced motion on.
- [ ] Release to www only with Khairul's go (push, PR, migration on live and deploy are his calls).
