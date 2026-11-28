# Catalogue review, step 2: Ren's screen — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ren can open the Catalogue tile on her phone, see everything waiting for review, open each find as a card with live Google photos, reviews and a map, and approve, edit then approve, reject with a reason, release or remove. She can undo a decision straight after making it, and see and undo the week's run.

**Architecture:**
- **Database:** one additive migration. It adds the `google_usage` count and its reserve function, and it lets `catalogue_reviews` record an undo (`undone`, `undoes`), groups the rows one call writes (`decision_group`, set by a trigger, so the four live decide functions stay untouched), and adds one SQL function that undoes the caller's latest decision on a target.
- **`admin` function:** read routes (the review list, a place card, the latest run) as plain SQL in a new `catalogueRead.ts`; a live Google route in `placesLive.ts` that stores nothing; and undo routes added to `catalogue.ts`.
- **Site:** a new `CatalogueScreen.tsx` (the list, cards, Reject sheet, Edit form, the message with Undo, and the run), with its words in `catalogueView.ts`. The tile turns on.
- **Not touched:** the engine (`server/`) apart from one added export in `server/areas.ts`, the four live decide functions, `undo_catalogue_run`, the sweep, and adding places by hand.

**Tech Stack:** Postgres 17 twin (`bash supabase/twin/run.sh`, needs Docker); Deno edge function with Hono and `npm:postgres@3.4.5`; Google Places API (New) and the Maps Static API through `fetch`; React + Tailwind; Vitest (`npx -y pnpm@10.34.3 test`).

**Spec:** `docs/superpowers/specs/2026-11-28-catalogue-review-screen-design.md` (approved by Khairul on 2026-11-28; vault DEC-024). It builds on `2026-11-27-catalogue-review-design.md`.

## Global Constraints

- **Live is shared.** `lemtlurqzmjdahbhunhz` and `admin` serve staging and production. **Nothing is applied, deployed, pushed or merged without Khairul's yes.** A read-only preflight on live comes before any apply.
- **Branch:** `feat/catalogue-screen` (the design is `0d48802`).
- **Additive only.** The migration adds columns, one trigger and one function. It replaces one check (`catalogue_reviews.decision`) with a wider one. No existing function is replaced.
- **Locked to `service_role`**, as in the 11-27 plan: `revoke execute … from public, anon, authenticated`, `grant execute … to service_role`, `set search_path = ''`, and `lock_timeout = '5s'` at the top.
- **Migration file:** `supabase/migrations/20261128000100_bestie_catalogue_undo.sql`.
- **Undo window: 2 minutes, enforced in SQL, by the same admin only.** The message on screen stays for **8 seconds**.
- **Google:**
  - The key is the function secret `GOOGLE_MAPS_API_KEY`. It is never in the repo, the browser or a URL the browser sees.
  - Nothing from Google is stored or logged.
  - At most **3 photos** per card and **5 reviews** (Google's own maximum).
  - The list never calls Google.
  - **Google must stay free.** The monthly caps are **900 Place Details calls, 900 photos and 9,000 maps** per UTC calendar month, held in one constant `GOOGLE_CAPS` in `placesLive.ts`. A call is reserved before it is made, and is never released.
- **Review words** that put a review first, in one constant: `women, woman, ladies, lady, female, comfortable, safe, staff, instructor, atmosphere, calm, vibe`. Matching is case-insensitive and on whole words.
- **Reject chips, in this order, with these words:** Not women-friendly · Doesn't feel right · Too far · Wrong price · Closed · Already listed · Not a fit · Other. They map to `not_women_friendly`, `doesnt_feel_right`, `too_far`, `wrong_price`, `closed`, `duplicate`, `not_a_fit`, `other`.
- **Run `counts` shape:** `{ found, changed, closed, held, failed }`, whole numbers. A missing or malformed key reads "not recorded".
- **Words:**
  - Text at least 14px (`text-sm`), no italics, the wellness palette, the `PILL`, `QUIET` and `FIELD` styles from `EventsScreen.tsx`.
  - No ids or technical words in anything Ren reads.
  - No "healthy", "clean" or "guilt-free".
  - No star rating or review count anywhere.
- **Phone first:** every screen works at 360px wide.
- **The repo is public.** Fixtures use `example.test` emails only.

## Review Focus

1. **Many cards opened in one month** (a long review session, or a bug that refetches). The count never passes a cap, and the card says photos are paused rather than failing. Owner: Task 1 twin test, Task 3 vitest.
2. **A double tap on Undo, or Undo after the 2 minutes.** The second call or the late call changes nothing and gets the words for its case ("That's already been undone." / "That can't be undone any more."). Owner: Task 1 twin test, Task 4 vitest.
3. **Undo after the sweep changed a field the decision edited** (for example an edited price the sweep then updated). It is refused with "That's changed since, so it can't be undone here." and nothing is written. Owner: Task 1 twin test.
4. **Google answers with no photos, no reviews, or fields missing** (a new place often has none). The card shows "No photos on Google yet" or "No reviews on Google yet". It never shows a blank or an error. Owner: Task 3 vitest.
5. **Google is slow or down.** The live route gives up after **6 seconds** and answers `unavailable`. The card still lets her decide. Owner: Task 3 vitest.

---

## File structure

| File | Responsibility |
|---|---|
| `supabase/migrations/20261128000100_bestie_catalogue_undo.sql` | `undone` and `undoes`, `decision_group` and its trigger, `bestie.undo_catalogue_decision`. |
| `supabase/tests/catalogue_undo.test.sql` | Twin tests for the migration. |
| `supabase/functions/server/areas.ts` (+ `areas.test.ts`) | Add `AREA_SHORT` and `nearestCentre`. |
| `supabase/functions/admin/catalogueRead.ts` (+ test) | Read SQL, row → JSON mapping, read handlers. |
| `supabase/functions/admin/placesLive.ts` (+ test) | The Google calls (behind an injected `fetch`), review ordering, the live handler. |
| `supabase/functions/admin/catalogue.ts`, `catalogueQuery.ts` (+ tests) | Undo bodies, SQL and words. |
| `supabase/functions/admin/app.ts`, `index.tsx` (+ `app.test.ts`) | Mount the routes and wire the real deps. |
| `src/app/wellness/functionClient/admin.ts` (+ test) | Client types and calls. |
| `src/app/admin/catalogueView.ts` (+ test) | Every word the screen builds from data. |
| `src/app/admin/CatalogueScreen.tsx`, `AdminSite.tsx`, `HomeScreen.tsx`, `tiles.ts` | The screen, routing, and the tile. |

---

### Task 1: Undo in the database

**Files:**
- Create: `supabase/migrations/20261128000100_bestie_catalogue_undo.sql`
- Create: `supabase/tests/catalogue_undo.test.sql` (same `pg_temp.check` and `pg_temp.raises` helpers and fixture style as `catalogue_review.test.sql`; fixture ids in the `e1xx` range)

**Interfaces:**
- Produces, in `bestie.catalogue_reviews`:
  - `decision` now also allows `'undone'`. Drop `catalogue_reviews_decision_check` and re-add it with the old six values plus `'undone'`.
  - `undoes bigint references bestie.catalogue_reviews(id)`, with the check `catalogue_reviews_undoes_rule: (decision = 'undone') = (undoes is not null)`.
  - `decision_group uuid`, set by the trigger `catalogue_reviews_group` (before insert, for each row) to `md5('catalogue:' || txid_current()::text)::uuid` when it arrives null. Every row one decide call writes shares it, because each call is one transaction.
- Produces `bestie.google_usage (month date, kind text check (kind in ('details','photo','map')), calls integer not null default 0 check (calls >= 0), primary key (month, kind))`, locked to `service_role` with RLS forced. It also produces `bestie.reserve_google_calls(p_kind text, p_n integer, p_cap integer) returns boolean`. For the current UTC month, this upserts and adds `p_n` only when `calls + p_n <= p_cap`, in one statement, and returns whether it did.
- Produces `bestie.undo_catalogue_decision(p_actor uuid, p_target text, p_place uuid, p_item uuid, p_content uuid) returns text`. It returns one of `'undone' | 'alreadyUndone' | 'tooLate' | 'notYours' | 'changedSince' | 'notFound'`.

- [ ] **Step 1: Write the failing twin tests**, each a `pg_temp.check` or `pg_temp.raises` call:
  - `decide_place` with 2 activities writes 3 rows sharing one non-null `decision_group`. Two separate calls get different groups.
  - Inserting `decision = 'undone'` without `undoes` raises `23514`. `undoes` set on an `approved` row raises `23514`.
  - Updating any row still raises (append-only holds).
  - **Undo an approved place:**
    - It returns `'undone'` and writes 3 `undone` rows, each with `undoes` = the row it takes back.
    - The place and both activities are back to `pending`.
    - `approved_at` and `approved_by` are null again.
    - `reviewed_at` and `reviewed_by` are those of the latest remaining decision, or null.
  - **Undo an `edited_approved` place** puts back `name` and each activity's prices from `edits` old values.
  - **Undo a rejected event** sets it back to `pending`.
  - **Undo a released content item** sets `screen` back to `held`. A removed one does the same.
  - **Refusals, each writing nothing:**
    - The same call again returns `'alreadyUndone'`.
    - Another admin's actor id returns `'notYours'`.
    - A decision with `decided_at` set 3 minutes ago (insert the fixture row directly with that time) returns `'tooLate'`.
    - A place whose `name` was changed after an edited approve returns `'changedSince'`.
    - A target with no decision returns `'notFound'`.
    - A row with `reason = 'bad_run'` is never picked: undoing a run's rejection returns `'notFound'`.
  - `anon` and `authenticated` cannot execute either function (`42501`).
  - **The Google count:**
    - `reserve_google_calls('photo', 3, 900)` from 0 returns true and stores 3.
    - From 898, it returns false and the count stays 898.
    - From 897, it returns true and stores 900.
    - Two reservations in a row both count.
    - An unknown kind raises `23514`.

- [ ] **Step 2: Run** `bash supabase/twin/run.sh`. Expected: it fails at the first new check, because the column doesn't exist.

- [ ] **Step 3: Write the migration.** The function, in one transaction:
  1. Pick the newest row on the target by `p_actor` where `decision <> 'undone'` and `reason is distinct from 'bad_run'`, that no `undone` row points at. If an `undone` row already points at the newest such row by anyone on that target, return `'alreadyUndone'`. If there's no row at all, return `'notFound'`.
  2. If `decided_by <> p_actor`, return `'notYours'`. If `decided_at < now() - interval '2 minutes'` or `decision_group is null`, return `'tooLate'`.
  3. For every row in its `decision_group`: if any later row (outside the group) exists on the same target, or any `edits` field's current value isn't the edit's `new`, return `'changedSince'`.
  4. Lock the targets `for update` in the same order the decide functions use: the place first, then the activities by `catalogue_item_id`.
  5. Put back each target's status (`pending`, or `held` for content) and each `edits` field's `old` value.
  6. Insert one `undone` row per group row, copying its target ids and `run_id`.

- [ ] **Step 4: Run** `bash supabase/twin/run.sh`. Expected: every `tests:` file ends with no `FAIL`. `catalogue_review.test.sql` still passes unchanged.

- [ ] **Step 5: Commit** `git add supabase/migrations/20261128000100_bestie_catalogue_undo.sql supabase/tests/catalogue_undo.test.sql && git commit -m "Catalogue undo: undone rows, decision groups, undo_catalogue_decision"`

### Task 2: The read routes

**Files:**
- Modify: `supabase/functions/server/areas.ts` and `areas.test.ts`
- Create: `supabase/functions/admin/catalogueRead.ts` and `catalogueRead.test.ts`

**Interfaces:**
- Produces in `server/areas.ts`:
  - `AREA_SHORT: Readonly<Record<keyof typeof AREA_CENTRES, string>>`. The value is the part in brackets when there is one ("Jumeirah Lake Towers (JLT)" → "JLT"); otherwise it's the name as it is.
  - `nearestCentre(p: LatLng): { area: string; short: string; km: number }`, with `km` rounded to 1 decimal.
- Produces in `catalogueRead.ts`:
  - `REVIEW_SQL`, `PLACE_CARD_SQL` (`$1::uuid`) and `LATEST_RUN_SQL`. Each returns one row with a `result json` column.
  - `reviewFrom(json): ReviewList`, `placeCardFrom(json): PlaceCard | null`, `latestRunFrom(json): LatestRun | null`.
  - `CatalogueReadDeps { review(): Promise<unknown>; placeCard(id: string): Promise<unknown>; latestRun(): Promise<unknown> }`.
  - Handlers `getReview`, `getPlaceCard` and `getLatestRun (c, deps)`. Each answers `{ data }`, 404 `{ problem: "That's no longer here." }`, or 500.
  - Types:

```ts
type Run = { id: string; startedAt: string }
type ListPlace = { id: string; name: string; areaText: string | null; short: string | null; km: number | null; activities: string[]; foundAt: string; runId: string | null }
type ListActivity = { placeId: string; itemId: string; placeName: string; title: string; priceMinAed: number; priceMaxAed: number; durationMin: number | null; foundAt: string; runId: string | null }
type ListEvent = { id: string; title: string; timeNote: string | null; endsOn: string | null; sourceUrl: string | null; placeId: string | null; placeName: string | null; foundAt: string; runId: string | null }
type ListContent = { id: string; title: string; kind: 'Video' | 'Podcast' | 'Recipe' | 'Other'; url: string; heldBecause: string | null; foundAt: string }
type ReviewList = { total: number; places: ListPlace[]; activities: ListActivity[]; events: ListEvent[]; content: ListContent[]; runs: Run[] }
type CardActivity = { itemId: string; title: string; status: 'pending' | 'approved' | 'rejected'; priceMinAed: number; priceMaxAed: number; durationMin: number | null; priceSource: string | null }
type PlaceCard = { id: string; name: string; status: string; areaText: string | null; website: string | null; listingUrl: string | null; openingHours: unknown; position: { lat: number; lng: number } | null; nearest: { area: string; short: string; km: number } | null; activities: CardActivity[]; signals: { id: string; kind: string; text: string; evidenceUrl: string }[] }
type LatestRun = { id: string; status: 'running' | 'done' | 'failed' | 'undone'; startedAt: string; finishedAt: string | null; counts: unknown; waitingNow: number; changesNow: number; undoneAt: string | null }
```

- **What each group holds:** places with `status = 'pending'`; activities with `status = 'pending'` whose place is `approved`; events are `catalogue_items` with `status = 'pending'`; content is `content_items` with `screen = 'held'`. Each group is ordered by found time, oldest first. `runs` is the distinct runs of the waiting finds, oldest first.
- **Content `kind`:** `youtube` → Video; `podcast_index` and `apple_podcasts` → Podcast; `recipe_api` → Recipe; anything else → Other.
- **`undoneAt`** is the `decided_at` of that run's first `bad_run` row, or null.

- [ ] **Step 1: Write the failing vitest tests:**
  - `nearestCentre({lat:25.07,lng:55.145})` gives `short 'JLT'` and `km 0`.
  - `AREA_SHORT['Dubai Marina'] === 'Dubai Marina'`.
  - `reviewFrom`:
    - `total` is the sum of all four groups.
    - A place with null `lat` gets `short: null` and `km: null`, and keeps `areaText`.
  - `placeCardFrom` turns numeric strings into numbers and returns null for a null result.
  - `latestRunFrom` passes `counts` through as it is, because the words decide later.
  - `getPlaceCard`:
    - A non-UUID id gives 404, and the deps are never called.
    - A null result gives 404.
    - A thrown dep gives 500 with no detail.

- [ ] **Step 2: Run** `npx -y pnpm@10.34.3 test supabase/functions/admin/catalogueRead.test.ts supabase/functions/server/areas.test.ts`. Expected: FAIL (the module is missing).

- [ ] **Step 3: Implement** both files. The SQL builds its JSON with `json_build_object` and `json_agg`. The distance uses `nearestCentre`, applied in `reviewFrom` and `placeCardFrom`, never in SQL.

- [ ] **Step 4: Run** the same command, then the full suite. Expected: PASS, and the `catalogueSeed.test.ts` FINGERPRINTS are unchanged.

- [ ] **Step 5: Commit** `git commit -m "Catalogue review: read routes for the list, a place card and the latest run"`

### Task 3: Live photos, reviews and map from Google

**Files:**
- Create: `supabase/functions/admin/placesLive.ts` and `placesLive.test.ts`

**Interfaces:**
- Consumes: `PlaceCard.position` and the stored `places.source` and `source_id`. The handler reads them through `deps.placeSource(id): Promise<{ source: string; sourceId: string; lat: number | null; lng: number | null } | null>`.
- Produces:
  - `type Live = { state: 'paused'; until: string } | { state: 'live'; photosPaused: boolean; mapPaused: boolean; photos: { url: string; by: string[] }[]; reviews: { text: string; author: string; when: string; mentions: boolean }[]; mapImage: string | null; listingUrl: string | null } | { state: 'notConnected' } | { state: 'unavailable' } | { state: 'notOnGoogle' }`
  - `orderReviews(rs): same[]`: the reviews that mention a review word come first, then the rest, each part keeping Google's order (newest first).
  - `mentions(text: string): boolean`
  - `liveFor(sourceId, pos, key, fetch): Promise<Live>`
  - `getPlaceLive(c, deps)`
  - `LiveDeps { placeSource(id); key: string | null; fetch: typeof fetch; reserve(kind: 'details' | 'photo' | 'map', n: number, cap: number): Promise<boolean>; now: () => Date }`
  - `GOOGLE_CAPS = { details: 900, photo: 900, map: 9000 }`
- **Reserving:**
  - Reserve 1 `details` before the details call. If refused, answer `paused` with `until` = the first day of the next UTC month, and make no call.
  - Reserve the photo count (at most 3) before the photo calls. If refused, `photosPaused: true` and no photo calls.
  - Reserve 1 `map` before the map call. If refused, `mapPaused: true` and `mapImage: null`.
- **The calls:**
  - Place Details: `GET https://places.googleapis.com/v1/places/{sourceId}` with `X-Goog-Api-Key` and `X-Goog-FieldMask: photos,reviews,googleMapsUri`.
  - Each of the first 3 photos: `GET https://places.googleapis.com/v1/{photo.name}/media?maxWidthPx=800&skipHttpRedirect=true`, which gives `{ photoUri }`.
  - The map: `GET https://maps.googleapis.com/maps/api/staticmap?center={lat},{lng}&zoom=15&size=640x240&scale=2&markers={lat},{lng}&key=…`, returned to the browser as a `data:image/png;base64,…` string so the key never leaves the function. A failed map call gives `mapImage: null` and does not fail the rest.
- **Limits:** one `AbortController` with a 6-second limit covers all the calls. A place whose `source` isn't `google` answers `notOnGoogle`. With no key, the answer is `notConnected` and nothing is fetched.

- [ ] **Step 1: Write the failing tests**, with a fake `fetch` that records URLs and headers:
  - No key gives `notConnected` with zero calls.
  - `source: 'manual'` gives `notOnGoogle`.
  - A details response with 5 photos fetches only 3. The key is never in any returned string.
  - `orderReviews` puts "Staff were lovely" and "LADIES only mornings" before "Great coffee", and keeps their order otherwise. `mentions('safely')` is false (whole words only).
  - Details with no `photos` and no `reviews` gives `state: 'live'` with `photos: []` and `reviews: []`.
  - A fetch that never resolves gives `unavailable` after the 6-second limit (use fake timers).
  - Details answering 403 or 500 gives `unavailable`.
  - A map call failing gives `mapImage: null` with the photos still there.
  - A non-UUID id gives 404.
  - A refused `details` reservation gives `{ state: 'paused', until: '2026-12-01' }` (for `now` = 2026-11-28) with zero fetches. For `now` = 2026-12-31T23:00Z, `until` is `'2027-01-01'`.
  - A refused photo reservation gives `photosPaused: true`, the reviews still there, and no photo fetch.
  - A refused map reservation gives `mapPaused: true`, `mapImage: null`, and no map fetch.
  - Every fetch is preceded by a reservation for it: count the calls on the fake `reserve` against the fake `fetch`.

- [ ] **Step 2: Run** `npx -y pnpm@10.34.3 test supabase/functions/admin/placesLive.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implement** `placesLive.ts`. It stays Deno-free: `fetch` is injected, and the PNG goes to base64 through `btoa` over the bytes.

- [ ] **Step 4: Run** the same test. Expected: PASS.

- [ ] **Step 5: Commit** `git commit -m "Catalogue review: live photos, reviews and map from Google, stored nowhere"`

### Task 4: Undo routes, mounting and wiring

**Files:**
- Modify: `supabase/functions/admin/catalogue.ts` and `catalogue.test.ts`, `catalogueQuery.ts` and `catalogueQuery.test.ts`, `app.ts` and `app.test.ts`, `index.tsx`

**Interfaces:**
- Consumes: Task 1's function; Task 2's and Task 3's deps and handlers.
- Produces:
  - `UNDO_DECISION_SQL = 'select bestie.undo_catalogue_decision($1::uuid, $2, $3::uuid, $4::uuid, $5::uuid) as result'`
  - `undoDecisionParams(actor, target, ids)`
  - `type UndoDecisionResult = 'undone' | 'alreadyUndone' | 'tooLate' | 'notYours' | 'changedSince' | 'notFound'`
  - `CatalogueDeps.undoDecision(actor, target: 'place' | 'place_activity' | 'event' | 'content', ids: { placeId?: string; itemId?: string; contentId?: string }): Promise<UndoDecisionResult>`
  - `undoAnswerFor(r)`, giving these answers:

| Result | Status | Body |
|---|---|---|
| `undone` | 200 | `{ ok: true }` |
| `alreadyUndone` | 409 | "That's already been undone." |
| `tooLate` | 409 | "That can't be undone any more." |
| `notYours` | 409 | "That can't be undone any more." (the same words: she never sees whose it was) |
| `changedSince` | 409 | "That's changed since, so it can't be undone here." |
| `notFound` | 404 | "That's no longer here." |

- **New routes, every one behind `admin(...)`:**
  - `GET /admin/catalogue/review`
  - `GET /admin/catalogue/places/:placeId`
  - `GET /admin/catalogue/places/:placeId/live`
  - `GET /admin/catalogue/runs/latest`
  - `POST /admin/catalogue/places/:placeId/undo`
  - `POST /admin/catalogue/places/:placeId/activities/:itemId/undo`
  - `POST /admin/catalogue/events/:itemId/undo`
  - `POST /admin/catalogue/content/:contentId/undo`
- **Wiring:** `AdminDeps` gains `catalogueRead: CatalogueReadDeps` and `placesLive: LiveDeps`. `index.tsx` wires them with `asServiceRole`, `Deno.env.get('GOOGLE_MAPS_API_KEY') ?? null`, the global `fetch`, `reserve` calling `select bestie.reserve_google_calls($1, $2::int, $3::int) as ok` through `asServiceRole`, and `now: () => new Date()`.
- **Route shape:** the spec's `/decisions/:reviewId/undo` becomes per-target undo routes. The live decide functions return text, not a review id, and changing their return type would mean replacing functions that are already live. *(Builder's call, within "exact JSON of the new routes".)*

- [ ] **Step 1: Write the failing tests:**
  - `undoDecisionParams` passes nulls for the ids the target doesn't use.
  - `undoAnswerFor` gives each status and the words in the table above.
  - In `app.test.ts`, each new route gives 401 without a token and 404 for a signed-in non-admin, like the existing catalogue routes. A non-UUID path gives 404 without calling the deps.

- [ ] **Step 2: Run** `npx -y pnpm@10.34.3 test supabase/functions/admin`. Expected: FAIL.

- [ ] **Step 3: Implement**, following the existing `decide` and `ids` helpers.

- [ ] **Step 4: Run** the admin tests, the full suite, and `deno check supabase/functions/admin/index.tsx`. Expected: vitest passes. `deno check` shows only the known `server/kv_store.tsx:16` error.

- [ ] **Step 5: Commit** `git commit -m "Catalogue review: undo routes; mount the read and live routes"`

### Task 5: The client and the words

**Files:**
- Modify: `src/app/wellness/functionClient/admin.ts` and `admin.test.ts`
- Create: `src/app/admin/catalogueView.ts` and `catalogueView.test.ts`

**Interfaces:**
- Produces in `admin.ts`:
  - Mirrors of `ReviewList`, `PlaceCard`, `LatestRun` and `Live`.
  - `catalogueProblem(e: FunctionError): string | null`, which reads `details.problem`.
  - Client methods:
    - `catalogueReview()`, `placeCard(id)`, `placeLive(id)`, `latestRun()`
    - `decidePlace(id, body)`, `decideActivity(placeId, itemId, body)`, `decideEvent(id, body)`, `decideContent(id, body)`, `undoRun(runId)`
    - `undoDecision(target, ids)`
  - The catalogue routes answer `{ data }` for reads and `{ ok: true }` for writes.
- Produces in `catalogueView.ts`. Each function is pure, and Dubai time is UTC+4 as in `view.ts`.
  - `REJECT_CHIPS: { reason: RejectReason; label: string }[]`, in the Global Constraints order.
  - `toReviewLine(total)`: "N to review", or "Nothing to review" for 0.
  - `foundLine(runs)`:
    - none → null;
    - one → "Found by Saturday's sweep, 29 Nov", using the weekday the run started in Dubai;
    - two or more → "Found by the last N sweeps".
  - `todayHours(openingHours, now)`: "Open today 7:00–21:00", "Closed today", or "Hours not found" for null or a shape it can't read.
  - `priceLine(a)`: "AED 150–180 per person · 50 min", or "AED 150 per person" when min equals max, with no minutes part when they're null.
  - `distanceLine(nearest)`: "2.1 km from the JLT centre", or "Position not found".
  - `approveLabel(n, edited)`: "Approve 2", "Approve 2 with changes", "Reject" when n is 0, and "Approve" for a single-activity card.
  - `doneMessage(name, decision, n, reasonLabel?)`: "Core Reform Studio approved, 2 activities", "… approved with changes", "… rejected: Doesn't feel right", "… released", "… removed".
  - `runLines(counts)`: five `{ label, value }` lines, each value a number or "not recorded". The labels are "New finds", "Your places updated", "Marked closed", "Content held" and "Couldn't read", mapping to `found`, `changed`, `closed`, `held` and `failed`.
  - `runHeading(run)`: "Still running", "This run stopped before it finished", "You undid this run on 30 Nov", or "Finished 06:42".
  - `undoRunConfirm(run)`: "Undo Saturday's run? 11 waiting finds will be rejected and 9 updates put back."
  - `pausedLine(until)`: "Photos and reviews are paused until 1 Dec, to keep Google free." `photosPausedLine(until)` is "Photos are paused until 1 Dec, to keep Google free."
  - `undoRunResult(r)`: "Run undone. 11 finds rejected, 9 updates put back.", plus " 2 updates were left because they've changed since." when anything was skipped.

- [ ] **Step 1: Write the failing tests**, one per function. Cover the exact strings above, the 0 / 1 / many cases, and a malformed `counts` (`null`, `{found:'x'}`, a missing key).
- [ ] **Step 2: Run** `npx -y pnpm@10.34.3 test src/app/admin/catalogueView.test.ts src/app/wellness/functionClient/admin.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the same tests. Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "Catalogue review: client calls and the screen's words"`

### Task 6: The screen and the tile

**Files:**
- Create: `src/app/admin/CatalogueScreen.tsx`
- Modify: `src/app/admin/tiles.ts` (catalogue `live: true`), `AdminSite.tsx` (screen `'catalogue'` and the tile count, asked like the Team count each time Home shows), `HomeScreen.tsx` (line `toReviewLine(n)`, blush pill when n > 0)

**Interfaces:**
- Consumes: Task 5.
- Produces: `CatalogueScreen({ currentGen }: { currentGen: () => number })`, with the same stale-answer guard as `EventsScreen`. Its internal views are `list | place | activity | event | content | run`.

- [ ] **Step 1: Build the list, then each card, then the Reject sheet, the Edit form, the message with Undo, and the run view**, as in spec §1–§7:
  - After a decision, open the next find in the same group, then the next group. With nothing left, go back to the list. Re-ask `catalogueReview()` after every decision and every undo, so the count is always the server's.
  - The message stays 8 seconds. Undo calls `undoDecision`. On success it re-opens the card it took back. On refusal it shows the route's words in the message.
  - The card's bottom bar is `sticky bottom-0`. Reject stays disabled until a chip is picked.
  - Edit errors show under their field, using `catalogueProblem`.
  - Edit sends `edited_approved` only when a value actually changed; otherwise it sends `approved`.
  - Tapping the hours line shows the whole week.
  - The live block loads after the card. While it loads, keep its space with plain tiles. For `notConnected`, show "Photos and reviews show here once Google is connected" and the listing link. For `unavailable`, show "Photos and reviews didn't load. Try again." with a Try again button.
  - Each review shows its author and the words "from Google". Each photo shows its `by` names.
  - **Keep each place's `Live` answer in memory** (a `Map` in the screen, keyed by place id) for as long as the screen is mounted. Reopening a card, or reopening it after Undo, uses the kept answer and makes no call. Try again after `unavailable` is the only refetch. Nothing goes to `localStorage` or `sessionStorage`.
  - For `paused`, show `pausedLine` and the listing link. For `photosPaused`, show `photosPausedLine` in the photo strip. For `mapPaused`, show the "Open in Google Maps" link.
- [ ] **Step 2: Check it at phone width.**
  - Write an **uncommitted** scratch entry in the session scratchpad that renders `CatalogueScreen` against a fake client with the fixtures from Task 5's tests.
  - Open it in the Browser pane at 360×800.
  - Screenshot the list, a place card, the Reject sheet, the Edit form, the Undo message, the run view, the `notConnected` card and the empty list.
  - Check the computed font sizes are at least 14px and nothing scrolls sideways.
- [ ] **Step 3: Run** the full suite and `npx -y pnpm@10.34.3 build`. Expected: PASS, and the build succeeds.
- [ ] **Step 4: Commit** `git commit -m "Catalogue review: Ren's screen, and the Catalogue tile turns on"`

### Task 7: Release (each step needs Khairul's yes)

- [ ] **Read-only preflight on live:**
  - `catalogue_reviews` row count and existing check names.
  - No trigger named `catalogue_reviews_group`.
  - `bestie.undo_catalogue_decision` absent.
- [ ] **Ask Khairul:** push and open a PR; apply `20261128000100` to live; redeploy `admin` through `deploy-function.yml`; add the secret `GOOGLE_MAPS_API_KEY`. Before the key goes in, Khairul sets a per-day quota on Places API (New) and the Maps Static API in the Google Cloud console, and a $1 budget alert, as the backstop. The secret is his step, once his key has the Places API (New) and the Maps Static API enabled. Without it the screen ships showing `notConnected`.
- [ ] **After deploy:**
  - Smoke the new routes: 401 without a token, and 404 for a non-admin.
  - Khairul signs in on `new.oriri.me`, opens Catalogue, and sees "Nothing to review" or the held content.
  - The PR states the caps and the per-card Google cost from Google's current price list, and links the current attribution rules.
