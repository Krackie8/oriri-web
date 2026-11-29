# The Saturday sweep — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every Saturday, a Claude Code cloud task on Khairul's plan reads the curated sites and posts up to 30 finds to a narrow sweep door in `admin`. The door checks each find, matches it to Google and writes it for Ren to review. It also refreshes approved places and content, all at $0. Members stop seeing prices.

**Architecture:**
- **Database:** one additive migration, which also replaces `undo_catalogue_run` so it holds a run's content.
- **`admin` function:** new `/admin/sweep/*` routes behind their own `SWEEP_TOKEN`. They are split into small Deno-free modules (`sweep*.ts`) tested with Vitest.
- **Cloud task:** a plain instructions file in the repo (`docs/sweep/`). The scheduled routine only points at it.
- **Site:** the price display goes from today's Day plan, and Ren's run view gains one line for sources that couldn't be read.

**Tech Stack:** Postgres 17 twin (`bash supabase/twin/run.sh`); Deno + Hono edge function with `npm:postgres@3.4.5`; Google Places API (New) Text Search and Place Details; Spoonacular, Podcast Index and YouTube Data API v3; React; Vitest (`npx -y pnpm@10.34.3 test`).

**Spec:** `docs/superpowers/specs/2026-11-28-saturday-sweep-design.md` (approved 2026-11-28, vault DEC-026). It builds on `2026-11-27-catalogue-review-design.md` and `2026-11-28-catalogue-review-screen-design.md`.

## Global Constraints

- **Live is shared.** Nothing is applied, deployed, pushed or merged without Khairul's yes. A read-only preflight comes before any apply.
- **Branch:** `feat/saturday-sweep` (the design is at `98693cf`, on top of `9c524af`).
- **Migration** `supabase/migrations/20261129000100_bestie_sweep.sql`:
  - `set local lock_timeout = '5s'` at the top;
  - additive, except `create or replace function bestie.undo_catalogue_run` (same signature) and dropping the check `places_approved_has_coords`;
  - locked to `service_role` (revoke from public, anon, authenticated; `search_path = ''`).
- **The sweep door:** every `/admin/sweep/*` route requires `Authorization: Bearer <SWEEP_TOKEN>`.
  - The token is compared in constant time.
  - A missing or wrong token gets 401 `{ error: 'Unauthorized' }`.
  - An admin JWT never opens these routes, and `SWEEP_TOKEN` opens no other route.
  - With `SWEEP_TOKEN` unset, every sweep route answers 503.
- **Writes the door may make:**
  - `pending` rows in `places`, `place_activities`, `place_signals` and `catalogue_items`;
  - updates to approved places, each logged in `catalogue_changes`;
  - `content_items` rows;
  - its own `catalogue_runs` row;
  - `bestie.google_usage` rows, through `reserve_google_calls` (every Google call is counted before it is made);
  - the DEC-023 return path: a rejected place (latest reason `bad_run` or `closed`) found again goes back to `pending`, taking the find's facts, with `reviewed_at`/`reviewed_by` cleared;
  - a known `pending` place whose position was cleared takes the match's `lat`, `lng` and `fetched_at` back (final review M-3; not a find).
  - Nothing else.
- **30 finds per run.** These count: a new place (its activities count with it), a new activity at an approved place, and a new event. Once 30 are stored, further finds get `capped`.
- **Google caps** (`bestie.reserve_google_calls`, UTC month): `search` 4,000 and `refresh` 800. Every call is reserved before it is made. The card's kinds (`details` 900, `photo` 900, `map` 9,000) are unchanged.
- **Firecrawl:** at most **200 reads per run**. The task's instructions enforce it, and the run records `reads` at finish so the number is visible.
- **Text limits (from the live checks):**
  - place name 1–200;
  - signal text 1–140, with an `evidence_url` starting `https://`;
  - event title 1–200;
  - `time_note` ≤ 60;
  - website, `source_url` and price source all `https://`.
- **Prices:** `0 ≤ min ≤ max ≤ 5000` AED per person. A place to eat is refused (`mealTooDear`) when no fitting dish is ≤ AED 300.
- **Activities:** only existing `catalogue_items.slug` values from the 29 seed items that have `needs_place = true`. A sweep never creates an activity kind.
- **Members never see a Catalogue price.** Her own entered budget may still show.
- **Copy:** no "healthy", "clean" or "guilt-free" in anything a Member reads; no ids or technical words in anything Ren reads; text at least 14px, no italics.
- **The repo is public.** No secret values in commits; fixtures use `example.test`.

## Review Focus

1. **The same venue twice in one run, or across runs** (for example a listing name differs slightly from Google's). It must match by Google place ID, so one place is stored once and the second find answers `known`. Owner: Task 4 test.
2. **The task retrying a post after a timeout.** A repeated find must not count twice toward 30 or create a duplicate row. Places are unique by `(source, source_id)`; events dedupe on `source_url`. Owner: Task 4 test.
3. **A run that dies half-way** (no finish call). The daily job marks it `failed` after 6 hours. Ren sees "This run stopped before it finished", and its finds stay reviewable and undoable. Owner: Task 2 twin test.
4. **Google's Text Search returning a Dubai-sounding place outside Dubai, or a chain branch in another area.** The match is accepted only inside the Dubai bounds and nearest to the stated area; otherwise `noGoogleMatch`. Owner: Task 4 test.
5. **An event whose end date passes before Ren reviews it.** It is not offered to her: the review list hides pending events whose `ends_on` is before today, and today's engine already ignores them. Owner: Task 4 test, plus a one-line filter in `REVIEW_SQL`.

---

## File structure

| File | Responsibility |
|---|---|
| `src/app/wellness/bestie/DayScreen.tsx`, `engine.ts`, `supabase/functions/server/bestie.ts` (+ tests) | No Catalogue price in Member-facing text |
| `supabase/migrations/20261129000100_bestie_sweep.sql`, `supabase/tests/sweep.test.sql` | Schema, undo-run change, daily job function |
| `supabase/functions/admin/sweepAuth.ts` | The token check |
| `supabase/functions/admin/sweepRuns.ts` | Open and finish a run, area counts, known check, due list |
| `supabase/functions/admin/sweepFinds.ts` | Place and event finds: validation, the 30 cap, writes |
| `supabase/functions/admin/googleMatch.ts` | Text Search match and Place Details refresh (injected fetch, reservations) |
| `supabase/functions/admin/sweepRefresh.ts` | Refreshes of approved places |
| `supabase/functions/admin/sweepContent.ts` | Content candidates from the three APIs; verdicts; the banned-word backstop |
| `supabase/functions/admin/app.ts`, `index.tsx` | Mount the routes and wire the deps |
| `src/app/admin/catalogue/RunView.tsx`, `catalogueView.ts`, client `admin.ts` | The "Couldn't read" line |
| `docs/sweep/README.md`, `docs/sweep/sources.md` | The cloud task's instructions, and the per-site terms check |

---

### Task 1: No prices in front of Members

**Files:** `src/app/wellness/bestie/DayScreen.tsx:950`, `src/app/wellness/bestie/engine.ts:245`, `supabase/functions/server/bestie.ts:525`, and their tests.

**Interfaces:** Produces no new interface. `rangeLabel` stays exported for Admin use, but nothing Member-facing calls it.

- [ ] **Step 1: Write the failing tests:**
  - `engine.test.ts`: `'why line never names a catalogue price'`. Build a plan whose item has `range: [50, 80]` and `budget: 500`, then assert the why text doesn't match `/AED \d|Free/`.
  - `bestie.test.ts` (server): `'why line names her budget, not a price'`. With `costAed: 0` and with `costAed: 120`, both read `Fits your 60 minutes and your budget.`
  - A `DayScreen` text check through the existing pure helper, or a new exported `itemMeta(o)` returning `'1 hr'`: assert it contains no `AED`.
- [ ] **Step 2: Run** `npx -y pnpm@10.34.3 test src/app/wellness/bestie supabase/functions/server`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement:**
  - Remove the `money(o.costAed)` span.
  - `engine.ts:245` keeps only time and fit wording: `"Fits your budget."` when budget > 0, otherwise `''`.
  - `bestie.ts:525` becomes one line: `Fits your ${input.minutes} minutes and your budget.`
  - Grep `src/app/wellness` and `supabase/functions/server` for `money(`, `rangeLabel(`, `AED` and `Free` in Member-facing strings, and fix any other hit. Her own budget chip (`DayScreen.tsx:226`) stays.
- [ ] **Step 4: Run** the same command plus the full suite. Expected: PASS, and the FINGERPRINTS are unchanged. *(Plans are unchanged; only words change. If a fingerprint covers why-text, report it rather than updating it.)*
- [ ] **Step 5: Commit** `Members never see a Catalogue price (DEC-026)`.

### Task 2: The migration

**Files:** create `supabase/migrations/20261129000100_bestie_sweep.sql` and `supabase/tests/sweep.test.sql` (fixture ids in `e2xx`).

**Interfaces — produces:**
- `alter table bestie.places drop constraint places_approved_has_coords`.
- `bestie.google_usage.kind` check widened to `('details','photo','map','search','refresh')`.
- `bestie.catalogue_runs.sources jsonb` (nullable): `{ "<site key>": "ok" | "failed" | "skipped" }`.
- `bestie.catalogue_runs.reads integer` (nullable).
- `bestie.content_items.run_id uuid references bestie.catalogue_runs(id)`, plus an index.
- `create or replace function bestie.undo_catalogue_run(p_actor uuid, p_run uuid) returns jsonb`: the same behaviour as today, plus every `content_items` row with that `run_id` and `screen = 'passed'` goes back to `held`. Content held this way writes no review row. The result gains `held: <n>`, and `UndoResult` in `catalogue.ts` and the client gain an optional `held` that defaults to 0.
- `bestie.sweep_daily() returns jsonb`, which does two things:
  - clears `lat`/`lng` on `source = 'google'` places whose `fetched_at < now() - interval '30 days'`, leaving status alone;
  - sets `status = 'failed'`, `error = 'The run didn''t finish.'` and `finished_at = now()` on runs `running` for more than 6 hours.
  - It returns `{ cleared, closedRuns }`.
- **The schedule is not in the migration** (pg_cron isn't in the twin). Task 9 runs `select cron.schedule('bestie-sweep-daily', '0 23 * * *', 'select bestie.sweep_daily()')` on live (23:00 UTC = 03:00 Dubai).

- [ ] **Step 1: Write the failing twin tests:**
  - An approved place with null lat/lng can now be stored.
  - `reserve_google_calls('search', 1, 4000)` returns true, and an unknown kind still raises `23514`.
  - `undo_catalogue_run` on a run with one `passed` content item makes it `held`, and the result has `held = 1`. Its existing tests in `catalogue_review.test.sql` still pass.
  - `sweep_daily()`:
    - a Google place with `fetched_at` 31 days old and `status approved` keeps its status, with lat/lng null;
    - a manual place is untouched;
    - a run started 7 hours ago becomes `failed` with that error.
  - `anon` cannot execute `sweep_daily` (`42501`).
- [ ] **Step 2: Run** `bash supabase/twin/run.sh`. Expected: FAIL.
- [ ] **Step 3: Write the migration.**
- [ ] **Step 4: Run** the twin. Expected: every test file passes.
- [ ] **Step 5: Commit.**

### Task 3: The sweep door: auth and runs

**Files:** create `sweepAuth.ts`, `sweepRuns.ts` (+ tests); modify `app.ts` and `index.tsx`.

**Interfaces — produces:**
- `sweepAuth(c, token: string | null): Response | null`: null when authorised; otherwise 401, or 503 when the token is unset.
- `interface SweepRunsDeps { openRun(model: string): Promise<string>; finishRun(id: string, f: RunFinish): Promise<'finished' | 'notRunning' | 'notFound'>; areaCounts(): Promise<{ area: string; members: number }[]>; known(c: Candidate[]): Promise<boolean[]>; due(limit: number): Promise<DuePlace[]> }`
- `type RunFinish = { counts: { found: number; changed: number; closed: number; held: number; failed: number }; sources: Record<string, 'ok' | 'failed' | 'skipped'>; reads: number; error?: string }`. The run's status is `failed` when `error` is present or every source is `failed`; otherwise `done`.
- `type Candidate = { name: string; website?: string }`. "Known" means:
  - the website's registrable domain matches a `places.website`, or the normalised name (lowercased, punctuation and "dubai" stripped) matches a place's name;
  - excluding places whose latest review reason is `bad_run`, and `closed`-rejected places.
- `type DuePlace = { placeId: string; name: string; website: string | null; activities: { itemId: string; slug: string; priceSource: string | null }[] }`: approved places with `fetched_at` older than 7 days, oldest first.
- **Routes:**
  - `POST /admin/sweep/runs` `{ model }` → `{ runId }`
  - `POST /admin/sweep/runs/:runId/finish`
  - `GET /admin/sweep/areas`
  - `POST /admin/sweep/known` `{ candidates }` (max 200) → `{ known: boolean[] }`
  - `GET /admin/sweep/due?limit=` (max 100)
- `areaCounts` returns Home areas with their member counts, never ids.

- [ ] **Step 1: Write the failing tests:**
  - No token → 401; wrong token → 401; unset → 503; an admin JWT on a sweep route → 401; `SWEEP_TOKEN` on `/admin/catalogue/review` → 401.
  - `finish` with `sources` all `failed` writes `status: 'failed'`.
  - `finish` on a run that isn't running → 409.
  - `known` with 201 candidates → 400.
  - `counts` with a non-integer → 400.
- [ ] **Step 2: Run** `npx -y pnpm@10.34.3 test supabase/functions/admin/sweep`. Expected: FAIL.
- [ ] **Step 3: Implement.** The SQL lives in `sweepRuns.ts` as constants, wired through `asServiceRole` in `index.tsx`. `SWEEP_TOKEN` comes from `Deno.env.get`.
- [ ] **Step 4: Run** the admin tests and the full suite. Expected: PASS.
- [ ] **Step 5: Commit.**

### Task 4: Place and event finds, and the Google match

**Files:** create `googleMatch.ts`, `sweepFinds.ts` (+ tests); modify `app.ts`, `index.tsx` and `catalogueRead.ts` (`REVIEW_SQL`).

**Interfaces:**
- **Consumes:** `reserve(kind, n, cap)` (as wired in `index.tsx` for the card), `GOOGLE_MAPS_API_KEY`, and the Task 3 auth.
- **Produces:**
  - `matchPlace(q: { name: string; area: string }, key: string, fetch, reserve): Promise<{ placeId: string; name: string; lat: number; lng: number; mapsUri: string | null } | 'noMatch' | 'paused' | 'unavailable'>`
    - Text Search (New): `POST https://places.googleapis.com/v1/places:searchText`, with field mask `places.id,places.displayName,places.location,places.googleMapsUri` and body `{ textQuery: "<name>, <area>, Dubai", maxResultCount: 5 }`.
    - It reserves 1 `search` call (cap 4,000) first, with a 6-second limit.
    - It accepts the first result inside the Dubai bounds (lat 24.75–25.40, lng 54.90–55.60) whose normalised name shares at least 60% of its words with the query name. Otherwise `noMatch`.
  - `type PlaceFind = { runId; name; area; website?; sourceUrl; activities: { slug; priceMinAed; priceMaxAed; durationMin?; priceSource }[]; signals?: { kind; text; evidenceUrl }[]; openingHours?: unknown; mealCheapestFitAed?: number }`
  - `type EventFind = { runId; title; timeNote?; endsOn; sourceUrl; venueName?; pillars; kind; energyFit; intensity; durationMin; costAed }`
  - `type FindResult = 'added' | 'known' | 'capped' | { refused: 'invalid' | 'noGoogleMatch' | 'mealTooDear' | 'noPrice' | 'unknownActivity' | 'paused' | 'runNotOpen' ; problem?: string }`
  - **Routes:** `POST /admin/sweep/places` and `POST /admin/sweep/events` → `{ result: FindResult }`.
- **Place write, in one SQL function call** (`bestie.sweep_add_place(p jsonb) returns text`, added to Task 2's migration file in this task, with its twin tests):
  - It locks the run and counts its stored finds.
  - It upserts on `(source, source_id)`:
    - an existing approved or pending place → add only the new activities as `pending` and answer `known`, or `added` when any were new;
    - rejected → the DEC-023 §8 return path.
  - It inserts `places` (`source 'google'`, `fetched_at now()`), `place_activities`, `place_signals`, and sets `run_id` and `last_run_id`.
- **Event write:** dedupe on `source_url`. Link `place_id` when `venueName` matches a known place's normalised name. Insert `catalogue_items` with `status 'pending'`, `run_id` and every engine field from the find.
- **Review list:** `REVIEW_SQL` hides pending events whose `ends_on < current_date` (Dubai date).

- [ ] **Step 1: Write the failing tests** (Vitest with a fake fetch and fake reserve; twin tests for `sweep_add_place`):
  - A match inside the bounds with a similar name is accepted.
  - A same-name place in Abu Dhabi (lat 24.45) gives `noMatch`.
  - A refused reservation gives `paused` with zero fetches.
  - The same Google ID posted twice in a run → `added`, then `known`, with one row and the count at 1.
  - The 31st new find → `capped`.
  - An unknown slug → `unknownActivity`.
  - `priceMinAed > priceMaxAed` → `invalid` with the live words "Check the prices: the lowest can't be above the highest."
  - A place to eat with `mealCheapestFitAed: 320` → `mealTooDear`.
  - An event without `costAed` → `noPrice`.
  - An event posted twice → one row.
  - A pending event that ended yesterday doesn't appear in `reviewFrom`.
- [ ] **Step 2: Run** the admin tests and the twin. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** both. Expected: PASS.
- [ ] **Step 5: Commit.**

### Task 5: Refreshing approved places

**Files:** create `sweepRefresh.ts` (+ test); add `bestie.sweep_refresh_place(p jsonb) returns jsonb` to the migration (+ twin tests); modify `googleMatch.ts`.

**Interfaces — produces:**
- `refreshFromGoogle(placeId: string, key, fetch, reserve): Promise<{ lat; lng; openingHours: unknown; closed: boolean } | 'paused' | 'unavailable'>`
  - Place Details (New): `GET https://places.googleapis.com/v1/places/{id}`, field mask `location,regularOpeningHours,businessStatus`.
  - It reserves 1 `refresh` call (cap 800) first.
  - `closed` = `businessStatus === 'CLOSED_PERMANENTLY'`.
- **Route** `POST /admin/sweep/refresh` `{ runId, placeId, prices?: { slug, priceMinAed, priceMaxAed, durationMin? }[] }`:
  - The door fetches Google itself and calls `sweep_refresh_place`.
  - That function updates lat, lng, `fetched_at`, `opening_hours`, `status = 'closed'` (when closed), and the prices of approved activities.
  - It writes one `catalogue_changes` row per changed field (`old_value`/`new_value`) with `run_id`, and sets `last_run_id`.
  - It returns `{ changed: n, closed: bool }`.
- A refresh never adds activities and never changes a pending or rejected place. It answers `notApproved` for those.

- [ ] **Step 1: Write the failing tests:**
  - A refresh with a new price logs one change with old and new values, and `undo_catalogue_run` puts it back.
  - `CLOSED_PERMANENTLY` sets `closed` and logs `status`.
  - An unchanged refresh logs nothing but still bumps `fetched_at`.
  - A refused reservation → `paused`, with no fetch and nothing written.
- [ ] **Step 2–4:** red, implement, green (admin tests and the twin).
- [ ] **Step 5: Commit.**

### Task 6: Content refresh

**Files:** create `sweepContent.ts` (+ test); modify `app.ts` and `index.tsx`.

**Interfaces — produces:**
- `GET /admin/sweep/content/candidates?runId=`: the door fetches with its own secrets and returns `{ candidates: { source; sourceId; title; url; durationMin?; summary; forSlug }[] }`. It returns at most 10 per source, excluding any `(source, source_id)` already stored. The three sources:
  - **Recipes:** Spoonacular `GET https://api.spoonacular.com/recipes/complexSearch?query=<q>&number=5&addRecipeInformation=true&maxReadyTime=20` with `SPOONACULAR_API_KEY`. Queries are the recipe-type slugs' titles: `fridge`, `oats`, `glowbowl`, `smoothiehome`.
  - **Podcasts:** Podcast Index `GET https://api.podcastindex.org/api/1.0/search/byterm?q=<q>&max=5` with `PODCASTINDEX_KEY`/`PODCASTINDEX_SECRET`. Auth headers: `X-Auth-Key`, `X-Auth-Date`, and `Authorization` = sha1(key+secret+date).
  - **Videos:** YouTube `search.list` (`part=snippet&type=video&videoDuration=short&maxResults=5`) with `YOUTUBE_API_KEY`.
  - A source whose key is missing is skipped and reported as `skipped`.
- `POST /admin/sweep/content` `{ runId, items: { source; sourceId; title; url; durationMin?; forSlug; verdict: 'pass' | 'hold'; reason? }[] }`:
  - It inserts `content_items` with `run_id`, and `screen` = `passed` or `held`.
  - **Backstop:** whatever the verdict, `held` with reason "Held by the word check" when the title or summary matches `BANNED_WORDS`. The list is: `diet, weight loss, lose weight, calories, fat burn, detox, cleanse, guilt-free, clean eating, supplement, cure, skinny, slim, keto, fasting`, matched case-insensitively as whole words or phrases.
- **Source mapping** to the live check: `spoonacular` → `recipe_api`, `podcastindex` → `podcast_index`, `youtube` → `youtube`.

- [ ] **Step 1: Write the failing tests:**
  - `verdict 'pass'` on the title "7-day detox smoothie" stores `held`.
  - A missing `SPOONACULAR_API_KEY` → recipes `skipped`, with the others still fetched.
  - An already-stored `sourceId` isn't returned again.
  - The Podcast Index auth header equals the sha1 for a fixed date.
- [ ] **Step 2–4:** red, implement, green.
- [ ] **Step 5: Commit.**

### Task 7: Ren sees which sources failed

**Files:** `catalogueRead.ts` (`LATEST_RUN_SQL` adds `'sources', r.sources`), `src/app/wellness/functionClient/admin.ts` (`LatestRun.sources`), `catalogueView.ts` (`failedSourcesLine(sources: unknown): string | null` → `"Couldn't read: Fresha, Mindbody"`, with names from a `SOURCE_NAMES` map and null when none failed), `catalogue/RunView.tsx`, and tests.

- [ ] **Step 1: Write the failing tests:**
  - `failedSourcesLine({ fresha: 'failed', mindbody: 'failed', bodify: 'ok' })` is `"Couldn't read: Fresha, Mindbody"`.
  - `null`, `{}` and all-`ok` give null.
  - An unknown key shows as given, never as an id-looking string. Keys are already plain site names.
  - `latestRunFrom` passes `sources` through.
- [ ] **Step 2–4:** red, implement (the line sits under the counts in `RunView`), green. Then build.
- [ ] **Step 5: Commit.**

### Task 8: The cloud task's instructions and the terms check

**Files:** create `docs/sweep/README.md` and `docs/sweep/sources.md`.

- [ ] **Step 1: The terms check.** For each of the 17 sites, read robots.txt and the terms of use. Record in `sources.md`: the key (as used in `sources`), the name, the URL, whether robots.txt allows it, the terms clause about automated access, and a verdict of `enabled` or `dropped: <reason>`. Zomato is `dropped: robots.txt disallows all`.
- [ ] **Step 2: Write `README.md`,** the task's instructions. It covers:
  - the run order (open run → known check → read sources → venue sites → pick 30 → post finds → refresh due → content → finish);
  - the budgets (200 Firecrawl reads; plain fetch first; Firecrawl only when the fetched page lacks the listing content);
  - the rules: never log in, fill in forms or get around a block; facts only from listing sites; prices, dishes and signals only from the venue's own site;
  - the tagging rules and the 13 place-needing slugs with their meaning;
  - the voice rules for the content verdict;
  - the door's exact request and response shapes (from Tasks 3–6) and `curl` examples using `$SWEEP_BASE` and `$SWEEP_TOKEN`;
  - what to do on each `FindResult`;
  - the finish call with counts.
  - The first-run switch: `MAX_FINDS=10`.
- [ ] **Step 3: Check it by dry run.** Run the instructions locally against a stub of the door: a tiny local Hono server returning canned answers, kept in the plan workspace and not committed. Confirm the task follows the order and stops at the budgets. Record the result in the task report.
- [ ] **Step 4: Commit** the docs.

### Task 9: Release (each step needs Khairul's yes)

- [ ] **Read-only preflight:**
  - `places_approved_has_coords` exists;
  - `google_usage` kinds;
  - no `sweep_*` functions yet;
  - `pg_cron` is available (`select * from pg_extension where extname = 'pg_cron'`; if it's absent, enabling it is a separate yes).
- [ ] **Khairul:**
  - creates the free Firecrawl, Spoonacular and Podcast Index accounts;
  - adds the Supabase secrets `SPOONACULAR_API_KEY`, `PODCASTINDEX_KEY`, `PODCASTINDEX_SECRET` and `SWEEP_TOKEN`. I generate the `SWEEP_TOKEN` value with `openssl rand -hex 32` and show it to him once, never committed.
- [ ] **Then, with yeses:**
  - push and open the PR;
  - apply the migration;
  - schedule the daily job;
  - deploy `admin`;
  - merge, which deploys staging;
  - smoke-test the sweep routes: 401 without the token, 503 never;
  - Khairul checks staging, then www.
- [ ] **The routine:** Khairul creates the scheduled cloud task on his Claude account, with:
  - the prompt "Follow docs/sweep/README.md in Krackie8/oriri-web";
  - the environment `SWEEP_BASE`, `SWEEP_TOKEN` and `FIRECRAWL_API_KEY`;
  - the schedule: Saturdays at 01:00 UTC (05:00 Dubai).
- [ ] **The first run by hand** with `MAX_FINDS=10`, with Khairul and Ren watching. Then check the run view, the finds, `google_usage` and the Firecrawl usage, and only then turn the schedule on.
