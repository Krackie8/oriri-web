# Growing the Catalogue — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fill the Catalogue every morning from one intake queue fed by Overture Maps Places, Ren's pasted links and Member suggestions, with a narrow trusted lane decided in the door, and stop storing Google positions and hours.

**Architecture:**
- **Database:** one additive migration. It adds the queue, area centres, trusted-slug switches and new SQL functions, and replaces `sweep_add_place`, `undo_catalogue_run`, `sweep_daily` and `sweep_refresh_place` with the same signatures.
- **`admin` function:** new Deno-free modules for the queue (`sweepIntake.ts`), the lane rule (`trustedLane.ts`) and Ren's intake screens (`catalogueIntake.ts`). The existing find, refresh and Google modules are edited.
- **`make-server`:** one Member route.
- **Cloud task:** a rewritten `docs/sweep/README.md`, plus an import script `scripts/overture/import.py` (also run by a GitHub Action fallback).

**Tech Stack:** Postgres 17 twin (`bash supabase/twin/run.sh`); Deno + Hono edge functions with `npm:postgres@3.4.5`; React; Vitest (`npx -y pnpm@10.34.3 test`); Python 3 + `duckdb` for the Overture import.

**Spec:** `docs/superpowers/specs/2026-12-05-catalogue-growth-design.md` (approved 2026-12-05, vault DEC-047). It builds on `2026-11-28-saturday-sweep-design.md`.

## Global Constraints

- **Live is shared** (`lemtlurqzmjdahbhunhz`). Nothing is applied, deployed, pushed or merged without Khairul's yes. A read-only preflight comes before any apply.
- **Branch:** `feat/catalogue-growth`.
- **Migration** `supabase/migrations/20261206000100_bestie_catalogue_growth.sql`:
  - `set local lock_timeout = '5s'` at the top;
  - additive, except `create or replace` of the four functions named above (same signatures) and widening the `places.source` check;
  - every function `security invoker set search_path = ''`, revoked from public, anon and authenticated, granted to `service_role`.
- **The trusted lane is decided by code, never by the task.** Its rules are in the spec, §6.
- **The trusted set at launch:** `yoga`, `reformer`, `hotclass`, `strength`, `swim`, `sauna`, `soundbath`, `massage` and `spaday`. **No meals.** Member suggestions never take the trusted lane.
- **Daily caps per run:** at most **20 trusted** and **10 pending**, so 30 finds in all (`MAX_FINDS` stays 30).
- **Firecrawl:** at most **30 reads a run**. Plain fetch always comes first.
- **Google:** nothing is stored but the place ID. No Google `lat`, `lng` or `opening_hours` is ever written. Refresh reads `businessStatus` only.
- **Overture:**
  - the queue takes confidence ≥ **0.5**, and the trusted lane needs ≥ **0.7**;
  - only places that are open and have a website;
  - credit "Overture Maps Foundation", and keep the Foursquare notice.
- **Member suggestions:**
  - signed-in Members only, **3 a day each**;
  - the website is required, https only;
  - links on `instagram.com`, `facebook.com`, `linktr.ee`, `tiktok.com`, delivery apps (`talabat.com`, `deliveroo.ae`, `careemnow.com`, `noon.com`) and listing sites are refused.
- **Voice:** a Member never sees a price. Never write "healthy", "clean" or "guilt-free" about food.
- **Today's data stays valid.** The 29 activities, the 13 place slugs and the FINGERPRINTS test are untouched.

## Review Focus

1. **The same venue arrives twice** (Overture, then Ren pastes its site). Expect one place, matched by website host, and never two rows.
2. **A Ren link or Member suggestion whose venue is already approved.** Expect `known`, with nothing re-reviewed or downgraded.
3. **A trusted approval undone by run undo, then found again next day.** Expect it back in Ren's list as pending (`bad_run` return path), not trusted again.
4. **The trusted cap is reached mid-run.** Expect the next trusted-eligible find to go pending while pending room remains, then `capped`.
5. **A Member posts a fourth suggestion, or a link to Instagram or a delivery app.** Expect a plain refusal message and no queue row.

Each line has its test in the owning task (Tasks 3, 3, 3, 3 and 7).

---

### Task 1: Schema: queue, areas, switches, source columns

**Files:**
- Create: `supabase/migrations/20261206000100_bestie_catalogue_growth.sql` (this task writes its first part; Tasks 2 and 3 append to it)
- Create: `supabase/tests/catalogue_growth.test.sql`

**Interfaces:**
- Produces these tables:
  - `bestie.catalogue_intake`:
    - `id uuid pk`, `route text check in ('overture','ren','member')`, `priority smallint` (1 ren, 2 member, 3 overture);
    - `name text null` (1–200), `website text null` (https), `area text null`;
    - `lat numeric(9,6) null`, `lng numeric(9,6) null`;
    - `overture_id text unique null`, `overture_category text null`, `overture_confidence numeric(4,3) null`;
    - `pillar text null check in ('move','meal','mindset','meet_up')`, `submitted_by uuid null`, `note text null` (≤ 280);
    - `state text not null default 'queued' check in ('queued','taken','done','dropped','failed')`, `outcome text null`, `taken_by_run uuid null references bestie.catalogue_runs(id)`, `tries smallint not null default 0`;
    - `created_at`, `updated_at`.
    - A check: `route = 'overture'` requires `overture_id`, `website`, `lat` and `lng`.
  - `bestie.area_centres (area text pk, lat numeric(9,6), lng numeric(9,6), radius_km numeric(4,1) default 3)`, seeded from `AREA_CENTRES` in `supabase/functions/server/areas.ts`, one row per area.
  - `bestie.trusted_slugs (slug text pk references bestie.catalogue_items(slug), on boolean not null)`, seeded with the 9 launch slugs `on` and the 4 meal slugs `off`.
- Produces these new columns: `bestie.places.overture_id text unique null`, and `places.source` check widened to `('google','foursquare','manual','overture')`.
- Produces `bestie.area_for(p_lat numeric, p_lng numeric) returns text`: the nearest centre within its `radius_km` (haversine), else `'Dubai (other)'`.
- RLS is enabled and forced on all three tables, with no policies (service_role only).

- [ ] **Step 1: Write the failing twin tests** in `catalogue_growth.test.sql`, using the `pg_temp.check` and `pg_temp.raises` helpers from `sweep.test.sql`:
  - `area_for(25.08, 55.14) = 'Dubai Marina'`;
  - `area_for(24.0, 54.0) = 'Dubai (other)'`;
  - an overture intake row without `overture_id` raises `23514`;
  - a second row with the same `overture_id` raises `23505`;
  - a place with `source = 'overture'` inserts;
  - `(select count(*) from bestie.trusted_slugs where on) = 9`;
  - no trusted slug is a meal slug (`bowl`, `brunch`, `lunch`, `juice`).
- [ ] **Step 2:** Run `bash supabase/twin/run.sh`. Expected: FAIL at the first check of `catalogue_growth.test.sql`.
- [ ] **Step 3: Write the migration's schema part** to the Interfaces above.
- [ ] **Step 4:** Run `bash supabase/twin/run.sh`. Expected: every test file passes.
- [ ] **Step 5: Commit** with `feat(catalogue): intake queue, area centres and trusted slugs (schema)`.

### Task 2: Queue functions (fill, take, drop, match)

**Files:**
- Modify: `supabase/migrations/20261206000100_bestie_catalogue_growth.sql` (append)
- Modify: `supabase/tests/catalogue_growth.test.sql`

**Interfaces:**
- Consumes the Task 1 tables and `area_for`.
- Produces:
  - `bestie.intake_upsert_overture(p jsonb) returns int`.
    - `p` is `{ places: [{ overtureId, name, website, lat, lng, category, confidence }] }`, at most 500.
    - It upserts by `overture_id`, sets `area = area_for(lat,lng)` and `priority = 3`, and never touches a row whose state is not `queued`.
    - It skips a row whose website host is already on a `places.website` or on a queued row.
    - It returns the number inserted.
  - `bestie.intake_add(p_route text, p_by uuid, p_name text, p_website text, p_area text, p_pillar text, p_note text) returns text`.
    - Answers: `'queued'`, `'duplicate'` (same website host queued or in `places`), or `'tooMany'` (a `member` with 3 rows already today, Dubai date).
    - Priority is 1 for `ren` and 2 for `member`.
  - `bestie.intake_take(p_run uuid, p_limit int) returns setof bestie.catalogue_intake`.
    - It first returns rows `taken` for more than 6 hours to `queued`, adding 1 to `tries`. A row at 3 tries goes to `failed`.
    - It then takes up to `p_limit` queued rows by `priority`, then member-area rank (`count(*)` of `bestie_member` per `home_area`, desc), then `created_at`. It uses `for update skip locked`.
    - It sets `state = 'taken'` and `taken_by_run = p_run`, then runs `intake_match_overture` on each `ren` or `member` row it took.
  - `bestie.intake_match_overture(p_id uuid) returns boolean`.
    - It looks for a queued or done `overture` row, or a place with `overture_id`, **with the same website host**.
    - If there's none, it looks for one **within 1.5 km of the row's area centre** whose normalised name equals the row's normalised name. Normalising here is lower case, `&` to `and`, punctuation stripped, whitespace collapsed, the same as `normaliseName` in `sweepRuns.ts`.
    - On a match it copies `overture_id`, `lat`, `lng` and `overture_category` onto the row. An `overture` row it matched becomes `done` with `outcome = 'merged'`.
  - `bestie.intake_drop(p_run uuid, p_id uuid, p_reason text) returns text`. It answers `'dropped'`, or `'notTaken'` when the row isn't taken by that run. The reason is 1–200 characters.
  - `bestie.intake_outcome(p_id uuid, p_outcome text)` (internal): sets `state = 'done'` and `outcome`.

- [ ] **Step 1: Write the failing twin tests.**
  - Upserting the same `overtureId` twice leaves 1 row.
  - A third Member row on the same day: `intake_add` answers `'tooMany'` on the 4th call.
  - `intake_take` order: ren before member before overture.
  - A stale taken row comes back with `tries = 1`.
  - A Ren row with `https://www.karmayoga.ae/classes` matches an overture row with `http://karmayoga.ae` and gains its `lat`, and the overture row becomes `done`/`merged`.
  - `intake_drop` from the wrong run answers `'notTaken'`.
- [ ] **Step 2:** Run the twin. Expected: FAIL.
- [ ] **Step 3: Implement the functions.** The website host is `lower(substring(website from '^https?://(?:www\.)?([^/:?#]+)'))`. Use one SQL helper, `bestie.host_of(text) returns text immutable`, so every comparison uses the same rule.
- [ ] **Step 4:** Run the twin. Expected: PASS.
- [ ] **Step 5: Commit** with `feat(catalogue): intake queue functions`.

### Task 3: Finds v2 (trusted lane, sources, undo, remove, Google compliance in SQL)

**Files:**
- Modify: `supabase/migrations/20261206000100_bestie_catalogue_growth.sql` (append)
- Modify: `supabase/tests/catalogue_growth.test.sql`

**Interfaces:**
- Consumes `intake_outcome` and `host_of`.
- Produces **`bestie.sweep_add_place(p jsonb) returns text`, replaced with the same signature.** New optional keys in `p`:
  - `intakeId`;
  - `trusted boolean` (what the door computed);
  - `source`, `sourceId`.

  The rules:
  - **`source`** defaults to `'google'`, with `placeId` as `sourceId`.
  - **`lat` and `lng` come only from the intake row** when `intakeId` is given. Any `lat` or `lng` in `p` is ignored, so Google's never lands.
  - **`overture_id`** is copied from the intake row.
  - **`trusted` is honoured only for a brand-new place.** Such a place is written `status = 'approved'`, `approved_at = now()`, `approved_by = null`, with its activities `approved`, plus one `catalogue_reviews` row: `target 'place'`, `decision 'approved'`, `decided_by null`, `note 'trusted lane'`, `run_id`. Any other case is written exactly as today.
  - **New answer words:** `'trusted'` (on top of `added`, `known`, `capped`, `runNotOpen` and `unknownActivity`).
  - **Caps:** `bestie.sweep_run_trusted(p_run uuid) returns int` counts trusted approvals. When `trusted` is requested and that count is ≥ 20, the find is written as pending if `sweep_run_finds - trusted < 10`. Otherwise the answer is `capped`. A pending find is capped when the pending count is ≥ 10.
  - **Known matching:** besides `(source, source_id)`, a place counts as the same place when `overture_id` matches or when `host_of(website)` matches a place's `host_of(website)`. That match goes through the existing known, rejected and closed branches.
  - **Outcome:** when `intakeId` is given, it calls `intake_outcome(intakeId, <answer>)`.
- Produces `bestie.remove_trusted_place(p_actor uuid, p_place uuid, p_reason text, p_note text) returns text`.
  - Answers: `'removed'`, `'notApproved'`, or `'notTrusted'` when the place's latest review isn't the `trusted lane` approval.
  - It sets the place and its activities `rejected` and writes a `rejected` review row.
- Produces **`bestie.undo_catalogue_run`, replaced.** Additionally, it rejects that run's trusted places (a review with `note = 'trusted lane'` and `run_id = p_run`) with reason `bad_run`, and counts them in `rejected`.
- Produces **`bestie.sweep_daily`, replaced.** It clears the position only `where source = 'google' and overture_id is null`.
- Produces **`bestie.sweep_refresh_place`, replaced.** It ignores `lat`, `lng` and `openingHours` from Google, and takes `openingHours` only from a new key `siteHours` (sent by the task). It keeps `closed`.
- Produces a one-off guard: `update bestie.places set lat = null, lng = null, opening_hours = null where source = 'google' and overture_id is null`.

- [ ] **Step 1: Write the failing twin tests**, one per rule:
  - A brand-new place with `trusted: true` answers `'trusted'`: the place is approved, its activities are approved, and there is 1 review row with `note = 'trusted lane'`.
  - `trusted: true` on an existing pending place answers `'known'` or `'added'` and stays pending.
  - A `lat` given in `p` with an `intakeId` whose row has `lat` 25.08 stores 25.08.
  - With no `intakeId`, `lat` is null.
  - **Review Focus 1:** an Overture place, then a Ren find with the same website host, answers `'known'`, and there is one row.
  - **Review Focus 2:** a Ren find for an approved place answers `'known'`, and its status is still `approved`.
  - **Review Focus 3:** after a trusted add, `undo_catalogue_run` makes it `rejected`/`bad_run`. A later find with `trusted: true` comes back `added` (pending), not `trusted`.
  - **Review Focus 4:** 20 trusted adds in one run, then a 21st `trusted: true` answers `'added'` (pending). After 10 pending, the next answers `'capped'`.
  - `remove_trusted_place` on a Ren-approved place answers `'notTrusted'`.
  - `sweep_daily` leaves an Overture place's position.
  - `sweep_refresh_place` with Google `lat` changes nothing about the position.
- [ ] **Step 2:** Run the twin. Expected: FAIL.
- [ ] **Step 3: Implement** to the Interfaces. Keep the existing lock order: run, place, activities.
- [ ] **Step 4:** Run the twin. Expected: PASS, with `sweep.test.sql` and `catalogue_undo.test.sql` still passing.
- [ ] **Step 5: Commit** with `feat(catalogue): trusted lane, Overture sources and Google compliance in SQL`.

### Task 4: Door: lane rule, intake routes, finds and refresh edits

**Files:**
- Create: `supabase/functions/admin/trustedLane.ts`, `trustedLane.test.ts`
- Create: `supabase/functions/admin/sweepIntake.ts`, `sweepIntake.test.ts`
- Modify: `supabase/functions/admin/sweepFinds.ts`, `sweepFinds.test.ts`, `sweepRefresh.ts`, `sweepRefresh.test.ts`, `googleMatch.ts`, `googleMatch.test.ts`, `sweepRuns.ts`, `sweepRuns.test.ts`, `sweepSources.ts`, `app.ts`, `index.tsx`, `src/app/admin/catalogueView.ts`, `src/app/admin/catalogue/RunView.tsx`

**Interfaces:**
- Consumes Task 2 and 3 SQL.
- Produces in `trustedLane.ts`:
  ```ts
  export type LaneInput = {
    route: 'overture' | 'ren' | 'member' | null   // null: not from the queue
    overtureConfidence: number | null
    slugs: string[]
    trustedSlugs: ReadonlySet<string>
    activities: { priceMinAed: number; priceMaxAed: number; priceSource: string }[]
    website: string | undefined
    googleMatched: boolean
  }
  export function trustedEligible(i: LaneInput): boolean
  ```
  It is true only when **all** of these hold:
  - the route is `overture` with confidence ≥ 0.7, or the route is `ren`;
  - there is exactly one slug, and it is in `trustedSlugs`;
  - `host_of(priceSource) === host_of(website)`, with the same rule as SQL, in a TS `hostOf`;
  - `priceMaxAed <= 2 * priceMinAed` and `priceMinAed > 0`;
  - `googleMatched`.
- Produces in `sweepIntake.ts`, handlers behind `sweep(...)` in `app.ts`:
  - `POST /admin/sweep/intake` → `{ inserted }` (`intake_upsert_overture`). 400 on more than 500, or a bad field.
  - `GET /admin/sweep/intake/next?runId=&limit=` → `{ items: IntakeItem[] }`, where `limit` is 1–25, default 25.
    ```ts
    export type IntakeItem = { intakeId: string; route: 'overture'|'ren'|'member'; name: string|null; website: string|null;
      area: string|null; overtureCategory: string|null; pillar: string|null; note: string|null }
    ```
    Positions are not sent to the task.
  - `POST /admin/sweep/intake/:id/drop` with `{ runId, reason }` → `{ result: 'dropped' | 'notTaken' }`.
- Changes to `postPlaceFind`:
  - New optional body field `intakeId` (uuid).
  - **With `intakeId`:** the listing-host check is replaced by "`priceSource` host equals the website host on every activity", and `sourceUrl` may be the venue's own site.
  - **No Google match with `intakeId`:** the find is written pending, with `source: 'overture'` and `sourceId` = the intake's `overture_id` when it has one, else `source: 'manual'` and `sourceId = hostOf(website)`. It never refuses `noGoogleMatch`.
  - **Without `intakeId`:** today's behaviour.
  - **Trusted:** it computes `trustedEligible` with `trustedSlugs` from `select slug from bestie.trusted_slugs where on`, and the intake's `route` and `overture_confidence` (one SQL read, `INTAKE_FOR_FIND_SQL`), and sends `trusted`.
  - **Answer:** `FindResult` gains `'trusted'`.
  - **The `PlaceWrite` type** drops `lat` and `lng`, and gains `intakeId?`, `trusted`, `source?` and `sourceId?`.
- Changes to the finish call (`sweepRuns.ts` and `sweepSources.ts`):
  - `parseFinish` accepts `counts.trusted` (a whole number, 0 or more; it defaults to 0 when absent, so an old task still finishes);
  - `SOURCE_KEYS` gains `overture`, `ren` and `member`, and so does `SOURCE_NAMES` in `src/app/admin/catalogueView.ts` ("Overture", "Ren's links", "Member suggestions"). The existing test that holds the two lists equal must still pass;
  - Ren's run view (`RunView.tsx`) shows "{trusted} went in without review" when it is more than 0.
- Changes to `refreshFromGoogle`: the field mask becomes `businessStatus` only, and it returns `{ closed }`. `RefreshWrite` drops `lat`, `lng` and `openingHours`, and gains `siteHours?` from the task's body (`parseRefresh` accepts `openingHours`, which is cleaned by `cleanHours`). The `inDubai` check on refresh is removed.

- [ ] **Step 1: Write the failing Vitest tests.**
  - `trustedLane.test.ts`: one passing case, then one test per rule that flips only that rule and expects `false`; plus a `member` route that is otherwise perfect, expecting `false`.
  - `sweepIntake.test.ts`: the three routes with fake deps, covering the limit bounds, a 501-place import answering 400, and a wrong-run drop.
  - `sweepFinds.test.ts`: an `intakeId` find with no Google match sends `source: 'manual'` and never answers `noGoogleMatch`; the written object has no `lat` key; a trusted-eligible find sends `trusted: true`; a find without `intakeId` from a non-listing host still answers `That source isn't enabled`.
  - `googleMatch.test.ts`: the refresh field mask equals `'businessStatus'`.
  - `sweepRefresh.test.ts`: the write carries no `lat` key.
  - `sweepRuns.test.ts`: a finish with `counts.trusted: 3` is stored with it; a finish without it stores 0; the source key `overture` is accepted.
- [ ] **Step 2:** Run `npx -y pnpm@10.34.3 test supabase/functions/admin`. Expected: FAIL.
- [ ] **Step 3: Implement** to the Interfaces. Wire the routes in `app.ts` and the SQL deps in `index.tsx`, following the `sweep.finds` pattern.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5: Commit** with `feat(admin): intake routes and trusted lane in the sweep door`.

### Task 5: Ren's intake routes (add, went-in, remove, queue, switches)

**Files:**
- Create: `supabase/functions/admin/catalogueIntake.ts`, `catalogueIntake.test.ts`
- Modify: `supabase/functions/admin/app.ts`, `index.tsx`

**Interfaces:**
- Consumes `intake_add`, `remove_trusted_place` and `trusted_slugs`.
- Produces these routes. All are `admin(...)`, so they need an admin JWT.
  - `POST /admin/catalogue/intake` with `{ website, area, note? }` → `{ result: 'queued' | 'duplicate' }`.
    - 400 when the website isn't https, or is on a refused host (the Global Constraints list).
    - 400 when `area` isn't a Home area or `'Dubai (other)'`.
  - `GET /admin/catalogue/trusted?days=7` → `{ places: { placeId, name, area, slug, priceMinAed, priceMaxAed, approvedAt }[] }`, newest first.
  - `POST /admin/catalogue/places/:placeId/remove` with `{ reason, note? }` → `{ result: 'removed' | 'notApproved' | 'notTrusted' }`. `reason` must be one of the existing reject reasons.
  - `GET /admin/catalogue/intake` → `{ counts: { route, state, n }[], recent: { intakeId, route, name, website, state, outcome, createdAt }[] }`. `recent` is the last 50 `ren` or `member` rows.
  - `GET /admin/catalogue/trusted-slugs` → `{ slugs: { slug, on, removed30d, trusted30d }[] }`.
  - `POST /admin/catalogue/trusted-slugs/:slug` with `{ on: boolean }` → `{ ok: true }`.
- Produces `export const REFUSED_HOSTS: readonly string[]` in `catalogueIntake.ts`. Task 7 copies this list into `make-server`, and a test keeps the two equal.

- [ ] **Step 1: Write the failing Vitest tests:**
  - each route's happy path;
  - a 401 without an admin;
  - `instagram.com/x` answers 400;
  - an unknown area answers 400;
  - remove with an unknown reason answers 400.
- [ ] **Step 2:** Run `npx -y pnpm@10.34.3 test supabase/functions/admin/catalogueIntake`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5: Commit** with `feat(admin): Ren's intake, went-in and trusted switches routes`.

### Task 6: Ren's screens in Admin → Catalogue

**Files:**
- Create: `src/app/admin/catalogue/IntakeView.tsx` ("Add a place" and "Queue"), `TrustedView.tsx` ("Went in without you", the switches), `intake.ts` (pure view helpers), `intake.test.ts`
- Modify: `src/app/admin/CatalogueScreen.tsx`, `src/app/wellness/functionClient/adminClient.ts`, `src/app/admin/catalogue/LiveParts.tsx`, `PlaceCardView.tsx`

**Interfaces:**
- Consumes the Task 5 routes.
- `adminClient` gains these methods:
  - `addIntake({ website, area, note })`
  - `trustedPlaces(days)`
  - `removeTrusted(placeId, reason, note)`
  - `intakeQueue()`
  - `trustedSlugs()`
  - `setTrustedSlug(slug, on)`
- Screen copy is exact:
  - Add box: "Add a place", the hint "We'll look it up tomorrow morning.", and the button "Add".
  - Duplicate answer: "We already have that one."
  - List title: "Went in without you".
  - Switch label: "Goes in without review".
  - Switch counts line: "removed {removed30d} of the last {trusted30d}".
  - Dropped reason: shown as given.
- The pending card carries a "Suggested by a Member" tag when the place's intake route is `member`. `GET /admin/catalogue/review` adds `suggestedByMember: boolean` per place, read from the intake row (Task 5 owns the SQL change, in `catalogueRead.ts`'s `REVIEW_SQL`; add it there).
- The live card for a place whose `source` isn't `google` shows "Not on Google: check the venue's own site" with the website link, instead of calling `/live`.

- [ ] **Step 1: Write the failing tests in `intake.test.ts`:**
  - `removedLine(2, 10) === 'removed 2 of the last 10'`;
  - `areaOptions()` lists every Home area plus `'Dubai (other)'`, and not `'Somewhere else'`;
  - `liveMode({ source: 'manual' }) === 'notOnGoogle'`.
- [ ] **Step 2:** Run `npx -y pnpm@10.34.3 test src/app/admin`. Expected: FAIL.
- [ ] **Step 3: Implement** the helpers and views in the existing `catalogue/` card style (`shared.tsx` parts).
- [ ] **Step 4:** Run the same command. Expected: PASS, and `npx -y pnpm@10.34.3 build` succeeds.
- [ ] **Step 5: Check the screens in the browser preview** (`preview_start`, admin route, Catalogue) with fake data from the fake transport, and take a screenshot.
- [ ] **Step 6: Commit** with `feat(admin): Add a place, Went in without you, Queue`.

### Task 7: Member suggestion (route and form)

**Files:**
- Create: `supabase/functions/server/suggest.ts`, `suggest.test.ts`
- Modify: `supabase/functions/server/index.tsx`, `src/app/wellness/functionClient/bestie.ts`, `src/app/wellness/bestie/DayScreen.tsx`
- Create: `src/app/wellness/bestie/SuggestSheet.tsx`, `suggestForm.ts`, `suggestForm.test.ts`
- Modify: the privacy notice and credits copy (`src/app/wellness/pages/` privacy page)

**Interfaces:**
- Produces `POST /make-server-a278ea32/bestie/suggest` with `{ name, website, area, pillar }`. It needs a signed-in Member (same guard as `/bestie/check-in`). Answers:
  - `{ result: 'thanks' }` for `queued` or `duplicate`, so a Member never learns what's in the queue;
  - 429 `{ error: "That's 3 for today. Thank you! Send more tomorrow." }` on `tooMany`;
  - 400 with a plain message for a bad field or a refused host.
- `export const REFUSED_HOSTS` in `suggest.ts` equals `catalogueIntake.ts`'s list, and a Vitest test reads both files and compares them.
- `functionClient.bestie.suggest(input)`.
- Form copy is exact:
  - Link under today's plan: "Know a good spot?"
  - Fields: "Name", "Its website", hint "The place's own website, not Instagram or a delivery app", "Area", "For" (Move, Meal, Mindset, Meet up).
  - Button: "Send to Ren". Done: "Thanks, Ren will take a look."
- Privacy line: "If you suggest a place, we use it only to add places to Oriri." Credits line: "Place data © Overture Maps Foundation (CDLA-Permissive-2.0); includes data © Foursquare Labs (Apache-2.0)."

- [ ] **Step 1: Write the failing tests.**
  - `suggest.test.ts`: a non-Member gets 401; a 4th suggestion gets 429 with the exact copy; **(Review Focus 5)** `https://instagram.com/x` and `https://www.talabat.com/x` get 400 and `intake_add` is not called; a duplicate answers `thanks`.
  - `suggestForm.test.ts`: `validSuggestion` refuses `http://` links and empty names.
- [ ] **Step 2:** Run `npx -y pnpm@10.34.3 test supabase/functions/server/suggest src/app/wellness/bestie/suggestForm`. Expected: FAIL.
- [ ] **Step 3: Implement.** The SQL call is `select bestie.intake_add('member', $1, $2, $3, $4, $5, null)`.
- [ ] **Step 4:** Run the same command. Expected: PASS, and the build succeeds.
- [ ] **Step 5: Check it in the browser preview:** the link shows under today's plan, and the sheet opens and submits to the fake transport. Take a screenshot.
- [ ] **Step 6: Commit** with `feat(bestie): Know a good spot? suggestions for Ren`.

### Task 8: Task instructions, Overture import, GitHub fallback

**Files:**
- Modify: `docs/sweep/README.md` (rewrite for the daily intake run), `docs/sweep/sources.md` (an Overture row, `enabled`)
- Create: `scripts/overture/import.py`, `scripts/overture/categories.json`, `scripts/overture/test_import.py`
- Create: `.github/workflows/overture-import.yml` (manual `workflow_dispatch` plus weekly `cron: '0 0 * * 6'`; **disabled by default**, with `if: vars.OVERTURE_VIA_ACTIONS == 'true'`)

**Interfaces:**
- `import.py --base $SWEEP_BASE [--release <id>] [--dry-run]`:
  - It finds the latest release from `https://stac.overturemaps.org/catalog.json` when no `--release` is given.
  - It queries `s3://overturemaps-us-west-2/release/<id>/theme=places/type=place/*` with DuckDB. The Dubai box is `55.05,24.95,55.45,25.35`, filtered to the categories in `categories.json`, `confidence >= 0.5`, operating and with a website.
  - It posts batches of 500 to `$SWEEP_BASE/intake` and prints the total inserted. It sends no Authorization header, because the proxy (cloud) or `SWEEP_TOKEN` (Actions, as `Authorization: Bearer`, only when `SWEEP_TOKEN` is set in the environment) adds it.
  - It records the release done by writing nothing: idempotent upserts make a re-run harmless.
- `categories.json`: the spec §3 Overture categories, with their slug hints. The builder confirms the names against the release's `taxonomy.primary` values with one DuckDB `select distinct` and records any renames in the file.
- **README daily steps,** in order:
  1. open the run;
  2. on Saturdays only, run `import.py` (upserts make a re-run harmless, and a new monthly release is picked up within a week);
  3. `intake/next`;
  4. per item, the own-site steps;
  5. post the find with `intakeId`, or drop it with a reason;
  6. refresh due places, sending `openingHours` from the site;
  7. content on Saturdays only;
  8. finish.

  It keeps all of today's rules, and adds: **never search the web for a website**, never read a listing site, at most 30 Firecrawl reads, at most 25 items.

- [ ] **Step 1: Write the failing test** `test_import.py` (pytest, no network). `build_rows()` on a fixture of 4 fake records keeps only the one that is open, has a website, is in a listed category and has confidence ≥ 0.5. `batches(1200)` gives `[500, 500, 200]`.
- [ ] **Step 2:** Run `python -I -m pytest scripts/overture -q`. Expected: FAIL.
- [ ] **Step 3: Implement** `import.py`, then rewrite the README and `sources.md`, and add the workflow.
- [ ] **Step 4:** Run the same command. Expected: PASS. Then run `python -I scripts/overture/import.py --base http://localhost:1 --dry-run` locally. Expected: it prints a Dubai row count over 1,000, and posts nothing.
- [ ] **Step 5: Commit** with `feat(sweep): daily intake instructions and the Overture import`.

### Task 9: Release (Khairul's yes at each step)

**Files:** none new. Vault records: `projects/oriri/state.md`, and the DEC-047 follow-up.

- [ ] **Step 1: Read-only preflight on live.** Confirm `bestie.places` has 0 rows with a Google position (the guard is a no-op), that no `catalogue_intake` table exists yet, and that the trigger and functions being replaced match `20261129000100`.
- [ ] **Step 2:** With Khairul's yes, apply the migration, then rerun the preflight queries to confirm.
- [ ] **Step 3:** With his yes, deploy `admin` and `make-server`. Smoke test:
  - `GET /admin/sweep/intake/next` without the token → 401;
  - `POST /bestie/suggest` without a session → 401.
- [ ] **Step 4:** With his yes, push the branch, open the PR and merge. The routine reads `main`.
- [ ] **Step 5: First Overture import by hand**, with Khairul watching. First run it from the cloud task (a one-off routine run). If PyPI or S3 is blocked there, set `OVERTURE_VIA_ACTIONS = true` and add `SWEEP_TOKEN` as a repository secret (Khairul does both), then run the Action by hand. Check `select route, state, count(*) from bestie.catalogue_intake group by 1,2`.
- [ ] **Step 6:** With his yes, change the routine's cron to `0 1 * * *` (05:00 Dubai, daily) with `RemoteTrigger update`, keeping its prompt. Watch the first daily run's log and counts.
- [ ] **Step 7:** Update the vault `state.md` and close the plan.
