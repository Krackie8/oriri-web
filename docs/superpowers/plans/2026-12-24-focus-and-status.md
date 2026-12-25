# Focus and Status Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** She picks 1 to 4 Pillars at Check-in and Bestie plans only those, with up to 3 choices for a single Pillar; Status becomes fair to specialists and pairs; Mindset becomes Me Time, Meet up becomes Meet, and seven activities and four parks join the Catalogue.

**Architecture:** A request with `focus` takes a new, separate picking path (`focusPlan.ts`, pure) and is labelled `bestie-11`; a request without it keeps today's code and the `bestie-10` label. The three choices are ordinary Suggestion rows with a `choice_rank`, and choosing only moves outcomes between them. Tier rules stay in `progress.ts`. Visitors get the same behaviour from the browser planner.

**Tech Stack:** Supabase Postgres (migrations, twin SQL tests with `bash supabase/twin/run.sh`), Deno edge functions `server` and `admin` (tested with Vitest), React + Vite + Tailwind. Tests: `npx -y pnpm@10.34.3 test`.

**Spec:** `docs/superpowers/specs/2026-12-24-focus-and-status-design.md` and `docs/superpowers/specs/2026-12-24-catalogue-additions.md`

## Global Constraints

- Work on branch `feat/focus-and-status`. Nothing is pushed, migrated or deployed before Task 10, and there only on Khairul's go at each step.
- Pillar order and display names: **Move, Meal, Me Time, Meet**. Stored keys `move, meal, mindset, meet_up` never change.
- Tile lines, exact: Move "A walk, a stretch or a class"; Meal "Something good to eat or drink"; Me Time "A podcast, a book or a massage"; Meet "Coffee with a friend, a call to family".
- Members never see a price, hours or a rating (DEC-026). The nearby shortlist stays nearest first, and money never affects a pick (ADR 0004).
- No copy tells her to balance her Pillars, and none says or implies that a place is safe for a woman alone.
- Learning needs the personalisation Consent (DEC-019). Rest and "seen" do not.
- A plan never exceeds her time (travel both ways included) or her budget.
- Engine label for a plan with focus: `bestie-11`. Without: `bestie-10`.
- New Member-facing copy goes through ux-copy and humanizer before release.
- Keep each file's line endings; do not reformat untouched lines.

## Review Focus

1. **Nothing fits her one Pillar** (Move, 5 minutes): an empty plan with the note, no crash, and the ring stays open. Tests in Tasks 3, 4 and 7.
2. **She checks in again after ticking a choice:** the ticked one still counts and is not offered again, and old choices do not appear in the new plan. Test in Task 4.
3. **Double tap or a stale screen on Choose:** the second call returns the current plan or `notOffered`; there is never more than one shown choice. Test in Task 5.
4. **A chosen or listed activity is retired during the day:** the card or choice drops out and the rest still shows. Tests in Tasks 4 and 5.
5. **Answers saved by the old app earlier today** (goals, no focus): a visitor keeps her plan and a Member can check in. Tests in Tasks 7 and 8.

---

### Task 1: Schema and Catalogue migration

**Files:**
- Create: `supabase/migrations/20261224000100_bestie_focus_schema.sql` (columns only), `supabase/migrations/20261224000200_bestie_focus_catalogue.sql` (activities, places, Pillar moves, lines), `supabase/tests/focus_store.test.sql`, `docs/rollback/2026-12-24-focus-catalogue.sql`
- Modify: `supabase/functions/server/catalogueSeed.ts`, `catalogueSeed.test.ts`, `testCatalogue.ts`, `supabase/tests/day_plan_store.test.sql`, `supabase/tests/places.test.sql`

Two migrations, because the Catalogue half reaches live Members the moment it runs: it is applied last (Task 10), after the new server and web app.

**Interfaces:**
- Produces (columns): `bestie.check_ins.focus bestie.pillar[]`, null or 1 to 4 distinct values; `bestie.suggestions.choice_rank smallint` null or 1 to 3.
- Produces (code): `FOCUS_SEED: SeedItem[]`, `focusSeedSql(): string`, `ME_TIME_MOVES = ['massage','sauna','soundbath','spaday']`, `REPILLARED: Record<string, Pillar[]>` (those four become `['mindset']`, `listentogether` becomes `['meet_up']`). `CATALOGUE_SEED` applies `REPILLARED` and includes `FOCUS_SEED`. `CATALOGUE_SEED_10` is the seed exactly as it is today, kept for the `bestie-10` fingerprints. `smallCatalogue()` is built from `CATALOGUE_SEED_10` by slug, leaving out the sixteen `FREE_SEED` slugs, so tests of the old rules do not move.

`FOCUS_SEED` (every item fits all energies unless noted):

| slug | title | pillars | kind | AED | min | needsPlace | other |
|---|---|---|---|---|---|---|---|
| `coffeefriend` | Coffee with a friend | meet_up | meetup | 40 | 45 | yes | |
| `colleaguelunch` | Lunch with a colleague | meal, meet_up | meal | 75 | 45 | yes | |
| `lovedonesdinner` | Dinner with your loved ones, phones away | meal, meet_up | meal | 0 | 60 | no | |
| `callfamily` | Call someone in your family | meet_up | reach_out | 0 | 10 | no | light, not fallback |
| `parkfriend` | Walk in the park with a friend | move, meet_up | gentle | 0 | 30 | yes | outdoor |
| `parkwalk` | Walk or jog in a park near you | move | gentle | 0 | 30 | yes | outdoor |
| `outdoorgym` | Outdoor gym session | move | workout | 0 | 30 | yes | outdoor, intensity 2, steady and high only |

Goals (read only by the old rules): `['connect']` for the first five, `['recharge','unwind']` for `parkwalk`, `['focus','glow']` for `outdoorgym`.

Places, inserted `approved`, `source 'manual'`, `source_id 'osm:<slug>'`, each `place_activities` row `approved` at price 0 to 0 with `price_checked_at = now()` and the evidence URL named in the additions spec:

| Place | lat, lng | area | activities |
|---|---|---|---|
| JLT Park | 25.074851, 55.146309 | Jumeirah Lake Towers (JLT) | parkwalk, parkfriend, outdoorgym |
| Al Barsha Pond Park | 25.101252, 55.202823 | Al Barsha | parkwalk, parkfriend, outdoorgym |
| Dubai Hills Park | 25.106318, 55.243539 | Dubai Hills Estate | parkwalk, parkfriend |
| Al Sufouh Park | 25.113248, 55.172029 | Al Sufouh | parkwalk, parkfriend |

- [ ] **Step 1: Write failing Vitest cases** in `catalogueSeed.test.ts`: the Catalogue migration's text contains `focusSeedSql()`; `CATALOGUE_SEED` gives `massage` pillars `['mindset']` and `listentogether` `['meet_up']`; every two-Pillar item includes `meet_up`; `CATALOGUE_SEED_10` still hashes to both `bestie-10` fingerprints when passed as `catalogue` to the memory store.
- [ ] **Step 2: Write the failing twin test `focus_store.test.sql`**, as `service_role`: `focus` rejects `'{}'` and `'{move,move}'` and accepts `'{meal,move}'` in that order; `choice_rank` rejects 0 and 4; four places are approved with 10 approved activities; `massage` is `{mindset}`; no `daily_lines` row has a `goal`; no active line's body mentions a Stepsister; `anon` cannot read `check_ins`.
- [ ] **Step 3: Run both.** `npx -y pnpm@10.34.3 test catalogueSeed` and `bash supabase/twin/run.sh`. Expected: the new cases FAIL.
- [ ] **Step 4: Write the seed code and both migrations.** Additive, `set local lock_timeout = '5s'`. The distinct check needs an immutable helper `bestie.distinct_pillars(bestie.pillar[]) returns boolean`, because a check cannot hold a subquery. The Catalogue migration also runs `update bestie.daily_lines set goal = null where goal is not null`. It touches no line's text and switches no line off: DEC-052 already reworded the Stepsister line on live. Do not edit `linesSeed.ts`: it must equal an applied migration and Ren's approvals. The rollback file undoes the Catalogue migration: it retires the seven items, rejects the four places, restores the five items' Pillars and the ten goals.
- [ ] **Step 5: Update the SQL tests:** `day_plan_store.test.sql`'s replayed inserts gain `focus` and `choice_rank` and its seed count becomes 58; `places.test.sql`'s item and place counts follow the new rows.
- [ ] **Step 6: Run the full** `npx -y pnpm@10.34.3 test` and `bash supabase/twin/run.sh`. Expected: all PASS, with no expectation of an old rule changed.
- [ ] **Step 7: Commit** `feat(bestie): schema and Catalogue for focus, Me Time and Meet`.

### Task 2: Fair tiers and the nearest next one

**Files:**
- Modify: `supabase/functions/server/progress.ts`, `progress.test.ts`, `supabase/functions/server/bestie.ts` (`profile`), `bestie.progress.test.ts`

**Interfaces:**
- Produces: `tierOf(levels: Levels): Tier`, used by `statusOf`.
- Produces: `nextTier(levels: Levels, sums: Sums): NextTier | null`, where `type NextTier = { tier: Tier; pillars: Pillar[]; level: number | null; levelsToGo: number }`. `pillars` empty and `level` null means the all-round route. Null at Iconic. The route is the one with the fewest Levels to go; ties go to the fewest further points, then one Pillar, two, all-round. (Fewest points first would tell a Meal specialist to grow Move.)
- Produces: `ProfileView.nextTier: NextTier | null`.

- [ ] **Step 1: Write the failing tests**

```ts
const lv = (move = 1, meal = 1, mindset = 1, meet_up = 1): Levels => ({ move, meal, mindset, meet_up })
expect(tierOf(lv(1, 4))).toBe('glowing')
expect(tierOf(lv(1, 7))).toBe('glowing')
expect(tierOf(lv(1, 8))).toBe('radiant')
expect(tierOf(lv(6, 6))).toBe('radiant')
expect(tierOf(lv(1, 10))).toBe('iconic')
expect(tierOf(lv(8, 8))).toBe('iconic')
expect(tierOf(lv(3, 2, 2, 2))).toBe('glowing')
// no Level combination is ever lower than the total-only rule (all 10,000)
expect(nextTier(lv(1, 6), { ...emptySums(), meal: 450 })).toEqual({ tier: 'radiant', pillars: ['meal'], level: 8, levelsToGo: 2 })
expect(nextTier(lv(1, 10), { ...emptySums(), meal: 1900 })).toBeNull()
```

- [ ] **Step 2: Run** `npx -y pnpm@10.34.3 test progress`. Expected: FAIL, `tierOf` is not exported.
- [ ] **Step 3: Implement.** Routes: Glowing total 9 or one Level 4; Radiant total 18, one Level 8 or two Level 6; Iconic total 28, one Level 10 or two Level 8. The all-round route raises whichever Pillar costs fewest points each time. Existing tier tests that build a total from one very high Level change to even spreads.
- [ ] **Step 4: Run** `npx -y pnpm@10.34.3 test progress members`. Expected: PASS, the admin tests included.
- [ ] **Step 5: Commit** `feat(status): one-Pillar and two-Pillar routes to every tier`.

### Task 3: The focus picker

**Files:**
- Create: `supabase/functions/server/focusPlan.ts`, `focusPlan.test.ts`

**Interfaces:**
- Consumes: types `CatalogueItem`, `Pillar` (type-only import from `bestie.ts`).
- Produces:

```ts
export interface FocusSignals {
  energy: Energy; minutes: number; budgetAed: number
  hot: boolean
  suits(i: CatalogueItem): number            // without the goal lift
  restingSince(i: CatalogueItem): string | null
  passedOverRecently(i: CatalogueItem): boolean
  out: Set<string>; banned: Set<string>      // as Ctx
  hardMoveStreak: boolean                    // an intensity 2 or 3 Move item completed on each of the last two days
  fitIn(i: CatalogueItem, money: number, minutes: number): Charge | null
}
export const allowedFor = (i: CatalogueItem, focus: Pillar[]): boolean
export const FOCUS_PILLAR_NAME: Record<Pillar, string>   // Move, Meal, Me Time, Meet
export const filedUnder = (i: CatalogueItem, focus: Pillar[]): Pillar
export function pickFocus(catalogue: CatalogueItem[], focus: Pillar[], s: FocusSignals):
  { items: { item: CatalogueItem; pillar: Pillar; charge: Charge }[]; choices: { item: CatalogueItem; charge: Charge }[] }
export function focusNote(catalogue: CatalogueItem[], focus: Pillar[], covered: Pillar[], energy: Energy, minutes: number): string | null  // null when every picked Pillar is covered
```

`items` holds one entry when one Pillar is picked; `choices` holds the other 0 to 2, and is empty for two or more Pillars.

Rules the signatures do not settle:
- `allowedFor`: every Pillar of the item is in `focus`, or `focus` is exactly `['meet_up']` and the item includes it.
- Candidate order: rested before resting (longest ago first), then fuller before light, then not passed over recently, then indoor first when `hot`, then `suits`, dearer, longer, slug. Light items skip `out`; fuller items skip `banned`.
- Two or more Pillars, in `focus` order: single-Pillar items first, holding back the shortest fitting light item's minutes for each Pillar still to come. Never hold back so much that the current Pillar's own shortest fitting item no longer fits: release the last-tapped Pillar's hold first. So the Pillar she tapped first is the last to go without; then two-Pillar items, only for Pillars both still open.
- One Pillar: the best three. If none is free and a free one fits, it takes the last place. If `hardMoveStreak` and none has intensity 1, the best intensity 1 item takes the last place not held by the only free one.
- `focusNote` copy, exact:
  - One Pillar, too little time: `Move needs at least 10 minutes. Add a little time, or pick something else.` (the shortest item for that Pillar and energy)
  - One Pillar, otherwise empty: `Nothing new for Meet fits right now. Add a little time, or pick something else.`
  - Several picked, none covered: `Nothing new for Move and Meal fits right now. Add a little time, or pick something else.`
  - Some of several missing: `Your 15 minutes went to Move and Me Time. The rest can wait for a longer day.`

- [ ] **Step 1: Write the failing tests**
  - `only what she picked`: all 15 focus sets, 3 energies, minutes 5, 10, 15, 20, 30, 60, 120, 240 and budgets 0, 40, 100, 200, 500. Every item passes `allowedFor`, total time and cost fit, no two items share a Pillar.
  - `a picked Pillar is empty only when nothing fits`: in the same grid, for a missing Pillar no light item of it fits the minutes left.
  - In 15 minutes, for every tap order of 2, 3 and 4 Pillars at each energy, the first-tapped Pillar has a card whenever anything of it fits 15 minutes.
  - `['move','meal']` in 20 minutes gives both. `['move']` in 5 gives none, and the note above. `['meal']` in 5 gives `waterfruit`.
  - `['meal','meet_up']`, 120 minutes, AED 200 gives two cards, neither `teafriend`.
  - `['meet_up']` may give `runclub`, and `filedUnder` returns `'meet_up'`.
  - `['meal']`, 60 minutes, AED 200 gives one item and two choices, all different, at least one free.
  - `hardMoveStreak` with `['move']`, high energy: at least one of the three has intensity 1.
  - Tap order: `['meal','move']` and `['move','meal']` at AED 150 each let the first Pillar spend first.
- [ ] **Step 2: Run** `npx -y pnpm@10.34.3 test focusPlan`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement `focusPlan.ts`.**
- [ ] **Step 4: Run it again.** Expected: PASS, in under a minute.
- [ ] **Step 5: Commit** `feat(bestie): pick only for the Pillars she chose`.

### Task 4: A focus Check-in on the server

**Files:**
- Modify: `supabase/functions/server/bestie.ts`, `index.tsx`, `catalogueSeed.test.ts` (fingerprints), `supabase/tests/focus_store.test.sql`
- Create: `supabase/functions/server/bestie.focus.test.ts`

**Interfaces:**
- Consumes: Tasks 1 and 3.
- Produces:
  - `parse` accepts `focus?: Pillar[]` (1 to 4, distinct, known; otherwise `Please pick at least one.`). `BESTIE_ENGINE_VERSION = 'bestie-11'`, `LEGACY_ENGINE_VERSION = 'bestie-10'`.
  - `CheckInRow.focus: Pillar[] | null`; `SuggestionRow.choice_rank: number | null`; `HistoryRow.choice_rank: number | null`.
  - `NewPlan.suggestions` entries may carry `outcome: 'shown' | 'not_picked'` (default `shown`) and `choice_rank`.
  - `DayPlan.checkIn.focus: Pillar[] | null`; `DayPlan.choices: SuggestionView[]`; `DayPlan.note: string | null`; `SuggestionView.pillar: Pillar`; `SuggestionView.needsReflection: boolean`.
  - `needsReflection(item: CatalogueItem): boolean`: includes `mindset`, not `needsPlace`, not the first breath. The only place this is decided: `proofKindOf`, `complete`, `reflect` and `view` all use it.

Rules:
- The top pick has `choice_rank` 1 and is `shown`; the others have 2 and 3 and are `not_picked`, each with its own venue shortlist, cut as if it were alone in the plan. All share the Check-in's `created_at`.
- `choices` holds the ranked `not_picked` rows. It is empty once any ranked row is completed, skipped or swapped, and comes back when a tick is undone, because it is read from the rows. If the shown one's item is retired, the best remaining choice stays choosable and the plan shows the list alone.
- `note` comes from `focusNote`, where `covered` counts every row of the plan whatever its outcome or retirement, except the first breath. So a skip or a swap never creates a note.
- `PILLAR_NAME` keeps its old words for plans without focus, because "why" lines are part of the `bestie-10` fingerprint. Focus plans use `FOCUS_PILLAR_NAME`.
- `why` for a focus plan replaces the goal sentence with `You asked for Meal, and this fits your hour.` The time words: `your 45 minutes` below 60, `your hour` at 60, `your 2 hours` for whole hours, `your 1 hour 30 minutes` otherwise, `your day` from 240. An item with two picked Pillars names both: `You asked for Meal and Meet`. When she has a budget, the Pillar has place items and none fits near her, the reason starts `Nothing nearby fits your time and budget, so here is one for home.`
- "A quick pick-me-up" is said when the picked Pillars' light fallbacks add up to more than her minutes (spec rule 6), not all four's.
- `restOf`: a `not_picked` row with `choice_rank` 1 rests 7 days. Ranks 2 and 3 count as passed over for 3 days. Unranked `not_picked` rows behave as today. `everShown` leaves out ranked `not_picked` rows.
- `newForYou` in a focus plan runs over the picked Pillars and allowed items only. It never swaps in an item that is in `choices`, resting or passed over, and the free and gentle guarantees of Task 3 still hold after it. `leaningPillar` considers only picked Pillars.
- A Me Time item with `needsPlace` earns its points with the tick; `reflect` on it returns `notFound` and pays nothing.
- A second reach-out in a day is never offered. A plan with no Suggestions has an open ring, and the first breath alone never closes a focus plan's ring.

- [ ] **Step 1: Write the failing tests** in `bestie.focus.test.ts`, one for each rule above, plus:
  - Move in 5 minutes: planned, no Suggestions, the note, an open ring, and the same after a reload;
  - a second Check-in after ticking a choice: the ticked one still counts, is not offered again, and old choices are gone;
  - tick a massage, then `reflect`: 10 Me Time points once;
  - a passed-over top pick is not back within 7 days, over 14 days;
  - a request without `focus` gives `bestie-10`, `choices` `[]`, `note` null and `focus` null.
- [ ] **Step 2: Run** `npx -y pnpm@10.34.3 test bestie.focus`. Expected: FAIL.
- [ ] **Step 3: Implement** in `bestie.ts` and the memory store, then the Postgres store in `index.tsx` (`recordPlan`, `history`, `everShown` and `loadStoredPlan`, replayed in `focus_store.test.sql`). The store must also read a database where only the schema migration has run.
- [ ] **Step 4: Fingerprints.** The `bestie-10` grids run on `CATALOGUE_SEED_10` without focus and must match the existing hashes. If they do not, the old rules changed: fix the code, never the hash. Add `FOCUS_FINGERPRINTS['bestie-11']` over a focus grid.
- [ ] **Step 5: Run** the full `npx -y pnpm@10.34.3 test` and `bash supabase/twin/run.sh`. Expected: all PASS.
- [ ] **Step 6: Commit** `feat(bestie): bestie-11 plans the Pillars she picks`.

### Task 5: Choose and swap

**Files:**
- Modify: `supabase/functions/server/bestie.ts`, `index.tsx`, `bestie.focus.test.ts`, `supabase/tests/focus_store.test.sql`

**Interfaces:**
- Consumes: Task 4's rows and view.
- Produces: `BestieStore.choose(memberId: string, planId: string, suggestionId: string, at: string): Promise<StoredPlan | null>`; `chooseSuggestion(store, user, suggestionId, now): Promise<ChangeOutcome>`; route `POST /make-server-a278ea32/bestie/suggestions/:id/choose`, answering through `changeReply`.

Rules:
- `choose` runs in one transaction under the member-row lock: only in her active plan of today, only a ranked `not_picked` row, only while no ranked row is completed, skipped or swapped. The shown ranked row becomes `not_picked` and the chosen one `shown`. It aborts unless its update of the shown row changes exactly one row (none is allowed only when the shown one's item is retired). Otherwise `notOffered`. Choosing the one already shown returns the plan unchanged.
- `skipSuggestion`'s `setOutcome` takes the same member-row lock, so a skip and a choose cannot cross.
- Choosing carries no taste penalty; a real Swap still does. The time gate counts from the Check-in for all three.
- Swap in a focus plan: the new item covers every picked Pillar the old card filled, passes `allowedFor`, and covers none that another open or done card fills.
- A plan from before midnight cannot be chosen from (`notFound`), like every other action.

- [ ] **Step 1: Write the failing tests:**
  - choose A, then B, then A: exactly one `shown` ranked row each time, and `personalWeight` 0 for all three; a real Swap scores -2;
  - choose the same one twice; choose from a replaced plan, from yesterday's plan, after a tick, after a skip, and after an old phone's Swap of the ranked card;
  - choose 90 minutes after the Check-in, then tick at once: accepted;
  - tick, undo, choose again;
  - the shown one's item is retired: another can still be chosen;
  - Meal and Meet open: swapping Meet never offers `teafriend` or `colleaguelunch`;
  - a plan without focus swaps by the old rule.
- [ ] **Step 2: Run** `npx -y pnpm@10.34.3 test bestie.focus`. Expected: FAIL.
- [ ] **Step 3: Implement**, with the SQL replayed in `focus_store.test.sql`, including two calls in a row.
- [ ] **Step 4: Run** the full test suite and the twin. Expected: all PASS.
- [ ] **Step 5: Commit** `feat(bestie): choose between up to three, without a penalty`.

### Task 6: Morning lines follow her focus

**Files:**
- Modify: `supabase/functions/server/morning.ts`, `bestie.ts` (`morning`), `index.tsx` (`morningSignals`), `bestie.morning.test.ts`

**Interfaces:**
- Produces: `LineContext.focus: Pillar[] | null`; `morningSignals().lastCheckIn.focus: Pillar[] | null`. A line's `pillar` matches when it is in `focus`; with `focus` null it matches `weakest`, as today.

- [ ] **Step 1: Write the failing test:** her last focus is `['meal']` and Move is her weakest; over 30 days no `move`, `mindset` or `meet_up` line is picked. With `focus` null the old result holds.
- [ ] **Step 2: Run** `npx -y pnpm@10.34.3 test morning`. Expected: FAIL.
- [ ] **Step 3: Implement.** Leave `linesSeed.ts` alone.
- [ ] **Step 4: Run again.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(bestie): morning lines follow the Pillars she picks`.

### Task 7: The Check-in and her day (Members)

**Files:**
- Modify: `src/app/wellness/bestie/{checkinFlow.ts,InputScreen.tsx,DayScreen.tsx,serverPlan.ts,state.ts,tracker.ts,dayCopy.ts,dayFooter.ts,engine.ts}`, `src/app/wellness/functionClient/bestie.ts`, their tests, and `supabase/functions/server/catalogueSeed.test.ts` (its `HOME_ITEMS` check becomes the sixteen plus the two below)
- Create: `src/app/wellness/bestie/focus.ts`, `focus.test.ts`, `ChoiceList.tsx`

**Interfaces:**
- Produces (`focus.ts`): `type Focus = 'move' | 'meal' | 'mindset' | 'meet_up'`; `FOCUSES: Focus[]`; `PILLAR_NAME: Record<Focus, string>`; `FOCUS_LINE: Record<Focus, string>`; `focusOf(i: { focus?: Focus[]; goals?: string[] }): Focus[]` (missing focus with goals gives Move, Meal and Me Time, plus Meet if goals include Connect; with neither gives `[]`); `joinNames(f: Focus[]): string` ("Move and Meal").
- Produces: `PlanInputs.focus: Focus[]`; `goals?` stays optional until Task 8, so the visitor planner keeps working (`i.goals ?? []`). `loadInputs` applies `focusOf` to the saved object before the defaults, so old answers are recognised. `CheckInInput.focus` replaces `goal`; client `bestie.choose(id): Promise<Result<ChangeOutcome>>`; `Plan.choices?: PlanItem[]`, `Plan.note?: string | null`.
- `ChoiceList({ options, onPick, onNone, busy })`, also used by the Swap panel so both look the same.

Copy, exact:
- Step 2: label `Your focus`; title `What would you like to focus on today?`; line `Pick one for a few choices, or more for one of each.`; footer `Pick at least one.`
- Steady energy: `Balanced, an easy pace`. Half day: `Room to linger`.
- Time note: `Bestie fits your Move and Meal picks into 1 hr.`; under 30 minutes: `Bestie finds something that fits 15 min.`
- One Pillar: heading `Bestie's pick for Meal`; then `Bestie's pick is first. Two more below if you'd rather.` / `Bestie's pick is first. One more below if you'd rather.` / no line. List title `Or choose one of these`; button `Choose`; last row `None of these today`.
- After `None of these today`: `That's okay. Check in again if you'd like something else.`
- `Done for today.` in place of `All 1 done.` in `dayFooter.ts`; the sentence after it stays. The learns card: `Planned around your steady energy, 1 hr, with Meal as your focus.`

- `HOME_ITEMS` for the two new activities with no place (the other five show places or a map search):
  - `lovedonesdinner`: `At home · or wherever you gather`; steps `Ask someone you love: "Dinner tonight?"`, `Phones in another room`, `Far away? Eat together on a call`
  - `callfamily`: `On your phone`; steps `Pick someone you miss`, `Call, or leave a voice note`, `Ask about their day before you tell yours`

- [ ] **Step 1: Write the failing tests:** `focusOf` for each case above; `presentOption` returns the two new entries; `STEP_TITLE`, `ENERGY_SUB`, `TIME_SUB` and `statusLine` copy; `toServerCheckIn` sends every pick in tap order and no `goal`; `fromServerPlan` maps `choices`, `note`, `pillar` and `needsReflection`, and still reads a plan from the old server (no `choices`, `focus` or `needsReflection`: then the old Mindset rule); `loadInputs` with `{ goals: ['Focus'] }` saved gives Move, Meal and Me Time.
- [ ] **Step 2: Run** `npx -y pnpm@10.34.3 test src/app/wellness`. Expected: FAIL.
- [ ] **Step 3: Implement.** Swap and Skip are hidden while `choices` belongs to the plan's one Pillar. An empty plan shows `note` and a "Check in again" link instead of the ring card and list. `plan_inputs_done` sends `focus`; choosing tracks `plan_item_choose`.
- [ ] **Step 4: Run again.** Expected: PASS.
- [ ] **Step 5: Look at it** in the preview at 375 px: the four tiles; one Pillar with 3, 2 and 1 options; Choose, tick, undo; two Pillars; the empty plan. Check focus order, and that a screen reader hears which choice was made. Use only the memory store or a visitor: staging shares the live database.
- [ ] **Step 6: Commit** `feat(bestie): the focus question and up to three choices`.

### Task 8: Visitors

**Files:**
- Modify: `src/app/wellness/bestie/engine.ts`, `engine.test.ts`, `DayScreen.tsx`

**Interfaces:**
- Consumes: Task 7's `focusOf`, `Plan.choices`, `ChoiceList`.
- Produces: `buildPlan(i, now)` returns one item for each picked Pillar that fits, `choices` for a single Pillar, and `note`; `chooseItem(i: PlanInputs, plan: Plan, id: string): Plan`.

Rules: kinds map to Pillars (`workout`, `gentle` Move; `meal`, `snack` Meal; `mindset`, `recovery`, `treat` Me Time; `meetup` Meet). The `Rest` card, `slotsFor`, `requires` and the goal score go. Add options `reachout` (5 min, free) and `teafriend` (30 min, free) as `meetup`. `friendwalk` needs 30 minutes, not 120. Items may still stretch to their `max`.

- [ ] **Step 1: Write the failing tests:** all 15 focus sets across the time and budget tiles give only picked Pillars, within time and budget; `['meet_up']` in 15 minutes gives `reachout`; `['mindset']` with AED 500 and 2 hours can give `massage`; `chooseItem` swaps the two and is reversible; inputs saved as `{ goals: ['Connect'] }` without focus still show a plan (`DayScreen` does not redirect).
- [ ] **Step 2: Run** `npx -y pnpm@10.34.3 test bestie/engine`. Expected: FAIL.
- [ ] **Step 3: Implement**, and update the old slot tests to the new rules.
- [ ] **Step 4: Run again, then look** at the visitor flow in the preview. Expected: PASS.
- [ ] **Step 5: Commit** `feat(bestie): visitors choose their focus too`.

### Task 9: Names, Profile, notices and docs

**Files:**
- Modify: `src/app/wellness/profile/{progressView.ts,MemberProfilePage.tsx}`, `functionClient/bestie.ts` (`Profile.nextTier?`), `HomeScreen.tsx`, `PhoneShowcase.tsx`, `picks.ts`, `suggestForm.ts`, `content.ts`, `seo.json`, `pages/PrivacyPage.tsx`, `src/app/admin/EventsScreen.tsx`, `WeeklyRecap.tsx`, `MorningCard.tsx`, `DayScreen.tsx`, `supabase/functions/server/index.tsx` (the reach-out refusal), `GLOSSARY.md`, `docs/adr/0003-only-members-check-ins-are-recorded.md`
- Create: `src/app/wellness/pillarNames.test.ts`

**Interfaces:**
- Consumes: `PILLAR_NAME` from `focus.ts`; `NextTier` from Task 2.
- Produces: `nextTierLine(n: NextTier | null): string | null`.

- [ ] **Step 1: Write the failing tests**

```ts
expect(nextTierLine({ tier: 'radiant', pillars: ['meal'], level: 8, levelsToGo: 2 })).toBe('Next: Radiant. Reach Level 8 in Meal, 2 Levels to go.')
expect(nextTierLine({ tier: 'radiant', pillars: ['move', 'meal'], level: 6, levelsToGo: 1 })).toBe('Next: Radiant. Reach Level 6 in Move and Meal, 1 Level to go.')
expect(nextTierLine({ tier: 'glowing', pillars: [], level: null, levelsToGo: 3 })).toBe('Next: Glowing. 3 more Levels in any Pillar.')
expect(nextTierLine(null)).toBeNull()
```

`pillarNames.test.ts` reads every source file under `src/app/wellness` and `src/app/admin`, asserts it found more than 50, and fails on a string literal or JSX text holding `Mindset`, `mindset` as a shown word, `Meet up` or `Meetup`. `PILLAR_NAME` in the server's `bestie.ts` stays as it is (Task 4). Allowed: stored category values matched against saved places (`HomeScreen.tsx`), listed by file in the test.

- [ ] **Step 2: Run** `npx -y pnpm@10.34.3 test profile pillarNames`. Expected: FAIL.
- [ ] **Step 3: Implement.** The Profile shows the next-tier line and `Me Time grows when you write a thought. A massage or a spa visit counts with a tick.` The privacy page says Check-ins keep `energy, time, budget and the Pillars you pick`. "Where places come from" adds `© OpenStreetMap contributors` with a link to openstreetmap.org/copyright. Public copy that promises all four Pillars says she chooses.
- [ ] **Step 4: Update `GLOSSARY.md`** (add Focus; correct Bestie, Check-in, Pillar, Day plan, Light version, Tier, and the Mindset and Meet up names) and ADR 0003.
- [ ] **Step 5: Run** the full `npx -y pnpm@10.34.3 test` and `npx -y pnpm@10.34.3 build`. Expected: PASS and a clean build.
- [ ] **Step 6: Commit** `feat(bestie): Me Time and Meet everywhere, and her next Status`.

### Task 10: Replay, review and release

**Files:**
- Modify: `docs/sweep/README.md`, both specs (what shipped)

- [ ] **Step 1: Replay.** A throwaway script outside the repo reads real Check-ins (read only, no names) and replays 42 days through the memory store: the real pattern, and the same single Pillar every day. Record repeats within 7 days for `bestie-10` and `bestie-11`. Stop and report if `bestie-11` repeats more for anyone who picks two or more Pillars.
- [ ] **Step 2: Free parks stay fresh.** Confirm that the daily run can refresh a `manual` place at price 0, and that its instructions list `coffeefriend`, `colleaguelunch` and the park activities. The door accepts it, but the run posts no price for a place without a website, so add a rule to `docs/sweep/README.md`: for a free public park, re-read its `priceSource`, and if it still says free, post 0 to 0. Without this they vanish from plans after 60 days (22 February 2027).
- [ ] **Step 3: Whole-branch review**, then fix what it finds.
- [ ] **Step 4: Copy** through ux-copy and humanizer. Khairul and Ren see the screens.
- [ ] **Step 5: Release, asking Khairul before each step:** 1. the schema migration; 2. `make-server` from the branch, then check that a Check-in from the current www still works; 3. `admin`; 4. merge and push `main`, which deploys staging; 5. www; 6. the Catalogue migration, last, so the parks appear only once the OpenStreetMap credit is live.
  Rollback, newest first: the rollback SQL; the previous www build; the previous `admin` and `make-server` (new columns are simply ignored). After going back to the old server, a thought on a Me Time ticked that day fails; its tick and points stay. Going back after someone reached a tier by a new route would show her a lower Status, so fix forward once that has happened.
- [ ] **Step 6: Check on live, read only:** the first `bestie-11` plan, the first tick on another recommendation, any empty Pillar, and no errors in the function logs.

---

# After the screens (Khairul, 2026-12-25)

Three more tasks, built before the release in Task 10. They follow "Changed after the screens" in the design, which wins over anything above.

### Task 11: Recommendations she can all do (server)

**Files:**
- Modify: `supabase/functions/server/{focusPlan.ts,bestie.ts,index.tsx,gameSettle.ts,game.ts,proof.ts}` as needed, their tests, `supabase/tests/{focus_store,completion_store,points_levels,daily_game_store}.test.sql` as needed

**Interfaces:**
- Removes: `chooseSuggestion`, `BestieStore.choose`, the `/choose` route, their tests and their SQL replay. None has been released.
- Keeps: `choice_rank` 1 to 3; rank 1 is `shown`, ranks 2 and 3 are `not_picked` until she ticks them.
- Changes: `DayPlan.choices` is the ranked rows 2 and 3, in rank order, whether or not she has ticked them (each a full `SuggestionView`, with `readyAt` and `done`), while the plan is active. `DayPlan.suggestions` holds rank 1 and, on other days, the cards as before; a ticked rank 2 or 3 stays in `choices` and is not repeated in `suggestions`.

Rules:
- `pickFocus` for one Pillar: the first item as before. Another item joins only when it is rested and not lately passed over. The free and gentle guarantees apply only among such items; they never bring in a repeat.
- `complete` accepts a ranked `not_picked` row of today's active plan. Undo puts it back to `not_picked`. After a new Check-in, an undo gives `replaced`, as for any other card.
- The ring of a one-Pillar day closes with the first ticked ranked row, whatever the other two are, and never on the first breath alone. Later ticks add their minutes to the grade. Undoing the only tick opens it again.
- `complete` never refuses with `mealCapped` or `reachOutCapped`. It saves the Completion with no ledger rows and no surprise drop. The first Meal of a mealtime and the first reach-out of a day earn as before. (The client keeps handling the two refusals from an older server.)
- Points: a tick earns the Pillar points for every item, Me Time included, except the first breath. `reflect` saves the thought, and pays only when that Completion has no ledger rows yet and would have earned them (a tick made before this release). Never twice.
- Swap and skip are refused (`notOffered`) for a ranked row in a one-Pillar plan. Plans with two or more Pillars, and plans without focus, keep both.
- `newForYou` never brings a repeat into `choices`. Rest: rank 1 rests 7 days; an unticked rank 2 or 3 is passed over for 3 days; a ticked one rests like any completed item.
- `bestie-10` hashes do not move. `bestie-11` may, and says why.

- [ ] **Step 1: Write the failing tests**, one for each rule, plus: tick 2, then 1, then 3, with ring and grade after each; undo in every order; a reload after each; a second Check-in after ticking rank 2; two Meals at lunch give points once and two Journal entries; undoing the Meal that earned leaves the other saved; a journal tick pays 10 and its thought pays 0; a tick from before the release with no ledger row is still paid by its thought, once; a Pillar with one fresh item shows one card.
- [ ] **Step 2: Run** the focused tests. Expected: FAIL.
- [ ] **Step 3: Implement** in the memory and Postgres stores alike, with the SQL replayed in the twin.
- [ ] **Step 4: Run** the full suite and the twin side by side. Expected: PASS.
- [ ] **Step 5: Commit** `feat(bestie): up to three recommendations, and she can do them all`.

### Task 12: The new one-Pillar day (Members and visitors)

**Files:**
- Modify: `src/app/wellness/bestie/{DayScreen.tsx,focus.ts,engine.ts,serverPlan.ts,swapView.ts,state.ts,tracker.ts,ringView.ts,dayFooter.ts}` as needed, `functionClient/bestie.ts`, tests. `ChoiceList.tsx` stays only for the Swap panel.

Rules:
- Layout as in the design: heading, line, `Bestie's pick`, its full card, `Other recommendations`, the other full cards. No Choose, no "None of these today", no Swap or Skip on these cards.
- With one card there is no `Other recommendations` heading and no line. If Bestie's pick was retired, the others show under `Other recommendations`.
- The line: three cards `Do one, two or all three. Each fits your time on its own.`; two cards `Do one or both. Each fits your time on its own.` After the first tick, with others left: `That's your Meal done. The others are here if you want more.` (one left: `The other is here if you want more.`)
- Every card has its tick, places, feeling, photo, thought and "Where did you go?" as on any other day.
- The ring card counts the day as done after one tick and shows the minutes she has done, never "1 of 3". The date card and footer agree with it.
- The device log and Journal show every ticked card. Visitors get the same day from the browser planner, extra cards only when they fit, and `chooseItem` goes. Their ticks survive a reload.

- [ ] **Step 1: Write the failing tests** for each rule, 3, 2 and 1 cards, each order of ticks, a retired pick, and a plan from an older server.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the full suite and the build side by side. Expected: PASS.
- [ ] **Step 5: Commit** `feat(bestie): Bestie's pick and other recommendations`.

### Task 13: The new wording

**Files:** wherever these lines live, client and server, plus `supabase/migrations/20261224000200_bestie_focus_catalogue.sql`, its rollback, `supabase/tests/focus_store.test.sql`, `src/app/wellness/join/consents.ts`, `supabase/functions/server/join.ts` (`CONSENT_VERSION`), `profile/Choices.tsx`, `pages/PrivacyPage.tsx`, `GLOSSARY.md`

| Where | Exact words |
|---|---|
| Step 2 line | `Pick as many as you like. Bestie plans around them.` |
| Step 3 line | `Bestie only suggests what fits.` |
| Time note, any focus and time | `Bestie will find Move and Meal ideas that fit 1 hr.` |
| Steady energy / Half day | `Somewhere in the middle` / `Plenty of time` |
| Why, focus plans | `Fits the time you have.` (after `New for you.` when it is) |
| No place nearby | `Nothing nearby fits your time and budget, so here's something for home.` |
| Too little time | `Move needs at least 10 minutes. Add a little time, or pick something else.` (unchanged) |
| Nothing fits | `Bestie couldn't find a Meet idea that fits. Try adding time, or pick something else.` (several: `Bestie couldn't find Move or Meal ideas that fit. Try adding time, or pick something else.`) |
| Some do not fit | `Move and Me Time fill your 15 minutes. Save the rest for a longer day.` |
| Next Status | `Reach Level 8 in Meal to become Radiant. 2 Levels to go.` / `Reach Level 6 in Move and Meal to become Radiant. 1 Level to go.` / `3 more Levels in any Pillar to become Glowing.` |
| Showcase | `Get ideas for Move, Meal, Me Time and Meet, with links to book, cook or listen.` / `Make time for the people who matter.` |
| Wrap-up card | `Tick off what you did, one at a time.` |
| Thought | `Add a thought (optional)`; saved: `Saved to your Journal.` |
| Join tick | `Make Bestie mine: learn what I love from my Check-ins.` Profile line: `Learn what I love from my Check-ins.` New `CONSENT_VERSION` |
| Privacy | after "never where exactly you are.": `If you tell Bestie where you went, we keep that too.` |
| Ren's morning line | `Connection counts. Message a friend, or plan a coffee together. ✨` (in the Catalogue migration; the rollback restores the old one) |

- The line about earning Me Time points goes from the Profile, and so do the point counts under the Levels: the bar stays, with a spoken label for screen readers (`Progress to Level 7`).
- No text a Member or visitor can see mentions points. A test scans for it.

- [ ] **Step 1: Write or update the tests.** - [ ] **Step 2: Run them.** Expected: FAIL. - [ ] **Step 3: Implement.** - [ ] **Step 4: Run** the full suite, the twin and the build side by side. Expected: PASS. - [ ] **Step 5: Commit** `feat(bestie): clearer words, and no talk of points`.

Then: a replay as in Task 10 step 1 with one Pillar a day, a look in the browser, one review of the whole change, and the screens to Khairul and Ren.
