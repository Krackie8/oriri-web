# Neutral venue shortlist Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Plan cards for place activities show up to 3 approved venues near her ("Places near you", nearest first, no prices or hours), plan cost and time come from real venue prices plus travel, and taps and "Where did you go?" are logged.

**Architecture:** A pure server module localises the catalogue for her area (real cost, venue minutes, travel) before `bestie-9`'s unchanged picking runs, then cuts a shortlist per place Suggestion from what is left of her budget and time. The shortlist and a cost/time snapshot are stored on the Suggestion; `view()` reads them. Two small endpoints record venue taps and "Where did you go?". The hard-coded `venues.ts` list and "Ren's picks" are removed.

**Tech Stack:** Supabase Postgres (migrations + twin SQL tests, `bash supabase/twin/run.sh`), Deno edge functions `server` and `admin` (tested with Vitest), React + Vite + Tailwind (`npx -y pnpm@10.34.3 test`).

**Spec:** `docs/superpowers/specs/2026-12-22-neutral-venue-shortlist-design.md`

## Global Constraints

- Members never see a price, an opening hour, "open now" or a rating (DEC-026 stays). `priceLabel` and plan totals stay off screen.
- Card heading copy: **"Places near you"**. No "Not paid", no "Ad", no payment wording anywhere Member-facing.
- Order of venues: distance only, nearest first; ties by name A to Z. Nothing else ranks a venue.
- Nearby = within `NEARBY_KM` (5) of her Check-in area's centre (`areas.ts` `centreOf`). Travel = `travelMin(km)` each way (3 min/km, min 10).
- A venue feeds anything only if: place `status = 'approved'`, has lat/lng, its `place_activities` row `status = 'approved'`, and `price_checked_at` within the last **60** days.
- Up to **3** venues per Suggestion.
- Proof time gate and ring minutes use the activity's own minutes (anchor venue's `duration_min` if set, else the catalogue's), never travel.
- Her tick is the Proof. "Where did you go?" is optional, one tap, never blocks, never reminded, earns nothing.
- Demand numbers: any cell with fewer than **5** distinct Members shows "fewer than 5". Never per Member.
- New tables: `revoke all ... from public, anon, authenticated; grant all ... to service_role;` plus RLS enabled and forced, as in `20261122000200_bestie_places.sql:61-68`.
- Engine version becomes `bestie-10`.
- Copy goes through ux-copy and humanizer before release, and Ren sees it.

## Review Focus

1. **Her area is "Somewhere else" or unknown** (`centreOf` returns null): every place activity behaves as "no venue near her" (scope `none`), nothing throws. Test in Task 2.
2. **Two place activities in one plan** (e.g. reformer and brunch) share the leftover budget: the plan total from snapshots never exceeds her budget, and each still gets at least one venue. Test in Task 4.
3. **A venue is closed or unapproved after the plan was made**: today's card drops that venue row instead of failing; the snapshot cost/minutes stay. Test in Task 4.
4. **A tap or "Where did you go?" naming a place not in that Suggestion's shortlist, or someone else's Suggestion**: refused (`notFound`), nothing written. Test in Task 5.
5. **Undo after "Where did you go?"**: undoing the Completion clears nothing else and a new tick can answer again. Test in Task 5.

---

### Task 1: Schema: price freshness, Suggestion snapshot, taps, "Where did you go?", and the ad rules ADR

**Files:**
- Create: `supabase/migrations/20261222000100_bestie_venue_shortlist.sql`
- Create: `supabase/tests/venue_shortlist.test.sql`
- Modify: `supabase/tests/day_plan_store.test.sql` (replayed insert gains the new columns)
- Create: `docs/adr/0004-venue-placement-rules.md`

**Interfaces:**
- Produces (columns):
  - `bestie.place_activities.price_checked_at timestamptz` — set to `now()` in `bestie.sweep_refresh_place` for every activity the venue's site confirmed a valid price for (the loop at `20261206000100_bestie_catalogue_growth.sql:975-995`, after the `continue when` guard, changed or not). Backfill: the row's `updated_at` (the table has no `created_at`), for rows with a non-null `price_max_aed`.
  - `bestie.suggestions`: `cost_aed numeric(8,2)`, `activity_min integer`, `travel_min integer`, `place_scope text check (place_scope in ('nearby','none'))`, all nullable (null = not a place activity or an older row). `places_shown uuid[]` already exists.
  - `bestie.completions`: `went_place_id uuid references bestie.places(id) on delete set null`, `went_elsewhere boolean not null default false`, check `not (went_elsewhere and went_place_id is not null)`.
  - `bestie.place_taps (id uuid pk default gen_random_uuid(), suggestion_id uuid not null references bestie.suggestions(id) on delete cascade, member_id uuid, place_id uuid references bestie.places(id) on delete set null, tapped_at timestamptz not null default now())`, index on `(suggestion_id)`. `member_id` nulled on account deletion like suggestions.
  - The function `sweep_refresh_place` is recreated with `create or replace` carrying the one added `update`.

- [ ] **Step 1: Write the failing twin test `venue_shortlist.test.sql`**, as `service_role`: the four columns exist on `suggestions`; `place_activities.price_checked_at` exists and is not null for every approved row after backfill; `place_taps` rejects `anon`/`authenticated` selects (permission denied); the completions check rejects `went_elsewhere = true` with a `went_place_id`; calling `bestie.sweep_refresh_place` with a confirmed unchanged price moves `price_checked_at` forward and leaves `updated_at` unchanged. Print `VENUE SHORTLIST TESTS PASSED`.
- [ ] **Step 2: Run** `bash supabase/twin/run.sh`. Expected: FAIL in `venue_shortlist.test.sql` (column does not exist).
- [ ] **Step 3: Write the migration** to the Interfaces block. Header comment: neutral venue shortlist (spec 2026-12-22), additive. `set local lock_timeout = '5s';` as in earlier migrations.
- [ ] **Step 4: Update `day_plan_store.test.sql`'s replayed `insertSuggestions`** to the new column list (Task 3 sends `cost_aed, activity_min, travel_min, place_scope, places_shown`).
- [ ] **Step 5: Write `docs/adr/0004-venue-placement-rules.md`**: the eight rules of spec §8 verbatim in meaning, status "accepted, internal until ads launch".
- [ ] **Step 6: Run** `bash supabase/twin/run.sh`. Expected: every suite PASSED, including `VENUE SHORTLIST TESTS PASSED`.
- [ ] **Step 7: Commit** `git commit -m "feat(bestie): schema for the venue shortlist, taps and where she went"`.

### Task 2: The pure places module

**Files:**
- Create: `supabase/functions/server/placesNearby.ts`
- Test: `supabase/functions/server/placesNearby.test.ts`

**Interfaces:**
- Consumes: `centreOf`, `distanceKm`, `travelMin`, `NEARBY_KM` from `areas.ts`; `CatalogueItem` from `bestie.ts` (type only).
- Produces:
  ```ts
  export interface PlaceOffer { placeId: string; catalogueItemId: string; name: string; area: string | null; lat: number; lng: number; googlePlaceId: string | null; priceMaxAed: number; durationMin: number | null; priceCheckedAt: string }
  export const PRICE_FRESH_DAYS = 60
  export const SHORTLIST_MAX = 3
  /** A place-needing item fitted with real numbers: cost and minutes of its cheapest fresh nearby venue (ties: nearest), plus travel there and back. */
  export interface Localised { item: CatalogueItem; scope: 'nearby' | 'none' | null; travelMin: number }
  export function localise(catalogue: CatalogueItem[], offers: PlaceOffer[], area: string, today: string): Map<string, Localised>
  export interface ShortlistEntry { placeId: string; km: number; travelMin: number; costAed: number; activityMin: number }
  /** Up to 3 eligible venues within `money` and `minutes` (activity + travel both ways), nearest first, ties by name. */
  export function shortlistFor(itemId: string, catalogueMin: number, offers: PlaceOffer[], area: string, today: string, money: number, minutes: number): ShortlistEntry[]
  export function mapsUrl(p: { name: string; googlePlaceId: string | null; lat: number; lng: number }): string
  ```
  - `localise` returns an entry for every item: `scope: null` for items without `needsPlace` (item unchanged, `travelMin: 0`); `'none'` when no fresh venue is nearby (item unchanged, `travelMin: 0`); `'nearby'` with `item` a copy whose `costAed` = that venue's `priceMaxAed` and `durationMin` = its `durationMin ?? item.durationMin`, and `travelMin` = 2 × `travelMin(km)`.
  - Fresh = `priceCheckedAt` ≥ `today` − `PRICE_FRESH_DAYS` days (Dubai dates, compare as `YYYY-MM-DD`).

- [ ] **Step 1: Write the failing tests**:
  - `'an item without needsPlace is untouched'`: `scope` null, same object values, `travelMin` 0.
  - `'no fresh venue nearby gives scope none'`: a venue 7 km away, and one 1 km away with `priceCheckedAt` 61 days ago → `scope: 'none'`, catalogue cost kept.
  - `'nearby takes the cheapest fresh venue, ties by distance'`: venues AED 180 @ 1 km and AED 140 @ 3 km → `costAed` 140, `travelMin` 2 × 10 = 20.
  - `'Somewhere else has no centre: every place item is none'` (Review Focus 1).
  - `'shortlist is nearest first, at most 3, within money and minutes'`: 5 venues → 3 returned in distance order; one over `money` left out; one whose `activityMin + 2×travel` exceeds `minutes` left out; equal distance → name order.
  - `'mapsUrl uses the place id when there is one'`: `https://www.google.com/maps/search/?api=1&query=Studio%20A&query_place_id=ChIJ123`; without one, `query=Studio%20A%2025.08%2C55.14`.
- [ ] **Step 2: Run** `npx -y pnpm@10.34.3 test supabase/functions/server/placesNearby.test.ts`. Expected: FAIL (module not found).
- [ ] **Step 3: Implement** `placesNearby.ts` to the Interfaces. Pure, no I/O, no imports beyond `areas.ts` and types.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(bestie): pure nearby-places rules"`.

### Task 3: Store ports for offers, place cards and the snapshot

**Files:**
- Modify: `supabase/functions/server/bestie.ts` (`BestieStore` at :201, `SuggestionRow` :83, `NewSuggestion` :108, `createMemoryBestieStore` :1427)
- Modify: `supabase/functions/server/index.tsx` (`postgresBestieStore` near :8265; `insertSuggestions` :8765)
- Test: `supabase/functions/server/bestie.test.ts` (memory store), `supabase/tests/day_plan_store.test.sql` (already updated in Task 1)

**Interfaces:**
- Consumes: `PlaceOffer` (Task 2).
- Produces:
  - `BestieStore.placeOffers(city: string): Promise<PlaceOffer[]>` — the eligibility filter's database half: approved place with lat/lng, approved activity row, non-null `price_max_aed` and `price_checked_at`. Freshness is applied in Task 2's code, not SQL.
  - `BestieStore.placeCards(ids: string[]): Promise<Map<string, { name: string; area: string | null; lat: number; lng: number; googlePlaceId: string | null }>>` — approved places only (a closed or rejected one is simply missing).
  - `SuggestionRow` gains optional `cost_aed?: number | null; activity_min?: number | null; travel_min?: number | null; place_scope?: 'nearby' | 'none' | null; places_shown?: string[] | null`. `NewSuggestion` carries them (they are not in its `Omit`).
  - `insertSuggestions` writes the five columns; `activePlan`'s suggestion select returns them.
  - `googlePlaceId` = `places.source_id` when `source = 'google'`, else null.
  - Memory store: `createMemoryBestieStore({ ..., offers?: PlaceOffer[], placeCards?: ... })` holds them.

- [ ] **Step 1: Write the failing test** in `bestie.test.ts`: `'memory store round-trips the snapshot'` — record a plan whose suggestion carries `cost_aed: 140, activity_min: 50, travel_min: 20, place_scope: 'nearby', places_shown: ['p1','p2']`; `activePlan` returns them unchanged.
- [ ] **Step 2: Run** `npx -y pnpm@10.34.3 test supabase/functions/server/bestie.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the port, memory store support and the Postgres SQL (`placeOffers` joins `places`/`place_activities`/`catalogue_items` on the item's city; `placeCards` by `id = any(${ids}::uuid[]) and status = 'approved'`).
- [ ] **Step 4: Run** the Vitest file and `bash supabase/twin/run.sh`. Expected: PASS, both.
- [ ] **Step 5: Commit** `git commit -m "feat(bestie): store reads venues and keeps the Suggestion snapshot"`.

### Task 4: Engine `bestie-10`: fit with real numbers, cut the shortlist, show it

**Files:**
- Modify: `supabase/functions/server/bestie.ts` (`context` :590, `fill` :677, `fit` :715, `quickFit` :768, `newForYou` :784, `view` :839, `checkIn` :870, `todayPlan` :902, `alternatives` :926, `swapOptions` :952, `swapSuggestion` :967, `appendSuggestion` callers, `SuggestionView` :320)
- Test: `supabase/functions/server/bestie.test.ts`, `supabase/functions/server/catalogueSeed.test.ts` (fingerprints)

**Interfaces:**
- Consumes: `localise`, `shortlistFor`, `mapsUrl` (Task 2); `placeOffers`, `placeCards` (Task 3).
- Produces:
  - `BESTIE_ENGINE_VERSION = 'bestie-10'`.
  - `SuggestionView` gains `places: { id: string; name: string; area: string | null; km: number; mapsUrl: string }[]`, `placeScope: 'nearby' | 'none' | null`, `travelMin: number`, and `searchUrl: string | null` (a Maps search for `<title> near <area>` when `placeScope === 'none'`, else null). `minutes` = snapshot `activity_min ?? item.durationMin`; `costAed` = snapshot `cost_aed ?? item.costAed`; `readyAt` from `activity_min ?? item.durationMin`.
  - `context()` returns `local: Map<string, Localised>` and its `catalogue` is the localised items (`Localised.item`). Fitting uses a `timeOf(i) = i.durationMin + (local.get(i.id)?.travelMin ?? 0)` everywhere it compares or subtracts time (`fill` fits/take, the shortOnTime check, `newForYou` slack, `alternatives` timeLeft/fits). `rank`/`quickRank` keep using `durationMin`.
  - After the items are final in `checkIn` (and for the picked item in `swapSuggestion`), walk place items in Pillar order: allowance money = budget − Σ(cost of other items, using shortlisted anchors already cut), allowance minutes likewise with `timeOf`; `shortlistFor(...)`; the first entry is the anchor; snapshot `cost_aed`, `activity_min`, `travel_min` from it and `places_shown` from the entries, `place_scope: 'nearby'`. Scope `'none'`: snapshot catalogue cost/minutes, `travel_min: 0`, `places_shown: []`. Non-place items: all snapshot fields null.
  - `view()` takes the `placeCards` map; distance per card is recomputed from her Check-in area's centre; a missing card is dropped from `places` (Review Focus 3).

- [ ] **Step 1: Write the failing tests** in `bestie.test.ts`, with a memory store seeded with offers near Dubai Marina:
  - `'a reformer plan near the Marina lists up to three venues nearest first'`: `places.map(p => p.name)` in distance order, length ≤ 3, `placeScope: 'nearby'`, `minutes` = the anchor's `duration_min`, `travelMin` = 2 × travel to the anchor.
  - `'the plan total from snapshots never passes her budget, with two place activities'` (Review Focus 2): budget 250, reformer and brunch venues → Σ`costAed` ≤ 250 and both have `places.length ≥ 1`.
  - `'venues exist but none fits her budget: the activity is not picked'`: budget 50, only reformer venues ≥ 140 → no reformer Suggestion.
  - `'no fresh venue near her: scope none with a search link'`: area Mirdif → `placeScope: 'none'`, `places: []`, `searchUrl` contains `Reformer%20Pilates%20near%20Mirdif`.
  - `'the time gate uses activity minutes, not travel'`: `readyAt` = shown at + activity minutes.
  - `'a venue closed after planning drops from the card, the snapshot stays'` (Review Focus 3).
  - `'swap picks carry their own shortlist'`.
- [ ] **Step 2: Run** `npx -y pnpm@10.34.3 test supabase/functions/server/bestie.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** to the Interfaces.
- [ ] **Step 4: Fingerprints** in `catalogueSeed.test.ts`: add `FINGERPRINTS['bestie-10']` equal to `bestie-9`'s hash for the existing grid (its memory store has no offers, so picks are unchanged) with a comment saying so, and a second fingerprint test over the same grid with offers seeded near Deira and Dubai Marina, recorded on first run.
- [ ] **Step 5: Run** `npx -y pnpm@10.34.3 test`. Expected: all PASS.
- [ ] **Step 6: Commit** `git commit -m "feat(bestie): bestie-10 fits place activities with real venues and shows the nearest three"`.

### Task 5: Taps and "Where did you go?"

**Files:**
- Modify: `supabase/functions/server/bestie.ts` (new functions; `BestieStore` ports; memory store)
- Modify: `supabase/functions/server/index.tsx` (two routes after `/feel` at :8828; Postgres ports)
- Modify: `src/app/wellness/functionClient/bestie.ts` (+ `bestie.test.ts`)
- Test: `supabase/functions/server/bestie.test.ts`, `supabase/tests/venue_shortlist.test.sql`

**Interfaces:**
- Produces:
  - `BestieStore.recordPlaceTap(memberId: string, suggestionId: string, placeId: string | null, at: string): Promise<boolean>` — false unless the Suggestion is hers and (`placeId` is in its `places_shown`, or `placeId` is null and its `place_scope = 'none'`).
  - `BestieStore.setWent(memberId: string, completionId: string, went: { placeId: string } | 'elsewhere' | null, at: string): Promise<boolean>` — false unless the Completion is hers and live, and a `placeId` is in its Suggestion's `places_shown`. `null` clears.
  - `export async function tapPlace(store, user, suggestionId, raw: unknown, now): Promise<{ outcome: 'saved' } | { outcome: 'notJoined' } | { outcome: 'notFound' }>` — `raw` is `{ placeId: string | null }`.
  - `export async function wentTo(store, user, completionId, raw: unknown, now): Promise<{ outcome: 'saved' } | { outcome: 'notJoined' } | { outcome: 'notFound' } | { outcome: 'invalid' }>` — `raw` is `{ placeId: string }`, `{ elsewhere: true }` or `{ clear: true }`.
  - Routes: `POST /make-server-a278ea32/bestie/suggestions/:id/place-tap` and `POST /make-server-a278ea32/bestie/completions/:id/went`, same shape as `/feel` (401 unauthenticated, UUID check, `changeReply` for notJoined/notFound, 400 for invalid, 500 with a gentle line). Success: `{ success: true }`.
  - Client: `bestie.placeTap(suggestionId: string, placeId: string | null)` and `bestie.went(completionId: string, went: { placeId: string } | 'elsewhere' | null)`, both `Promise<Result<void>>`; a failed tap is ignored by the UI.

- [ ] **Step 1: Write the failing tests**:
  - `'a tap on a shortlisted venue is saved'`; `'a tap on a venue not shown, or on her friend's Suggestion, is notFound and writes nothing'` (Review Focus 4); `'a search tap is saved only when scope is none'`.
  - `'where did you go saves a shown venue, elsewhere, or clears'`; `'a place not shown is notFound'`; `'after undo and a new tick she can answer again'` (Review Focus 5).
  - Client `bestie.test.ts`: both methods POST the right path and body.
  - Twin: `recordPlaceTap`'s SQL refuses a place outside `places_shown`.
- [ ] **Step 2: Run** `npx -y pnpm@10.34.3 test` and `bash supabase/twin/run.sh`. Expected: FAIL.
- [ ] **Step 3: Implement** to the Interfaces.
- [ ] **Step 4: Run** both. Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(bestie): record venue taps and where she went"`.

### Task 6: The Member card

**Files:**
- Modify: `src/app/wellness/functionClient/bestie.ts` (`Suggestion` :27 gains `places`, `placeScope`, `travelMin`, `searchUrl`)
- Modify: `src/app/wellness/bestie/serverPlan.ts` (+ `serverPlan.test.ts`)
- Modify: `src/app/wellness/bestie/engine.ts` (`PlanItem` gains `places`, `placeScope`, `travelMin`, `searchUrl`, `completionId`)
- Create: `src/app/wellness/bestie/PlacesNearYou.tsx`, `src/app/wellness/bestie/placesCopy.ts` (+ `placesCopy.test.ts`)
- Modify: `src/app/wellness/bestie/DayScreen.tsx` (venue line :783-791; the done `Reveal` :805-812)

**Interfaces:**
- Consumes: Task 4's `SuggestionView` fields; Task 5's client methods.
- Produces:
  - `placesCopy.ts`: `PLACES_HEADING = 'Places near you'`, `NONE_LINE = "We haven't checked places near you yet"`, `SEARCH_LABEL = 'Search near you'`, `WENT_QUESTION = 'Where did you go?'`, `ELSEWHERE = 'Somewhere else'`, `travelLine(min: number): string` → `'+ about 20 min travel'`, `HOW_TITLE = 'How Bestie picks places'`, `HOW_BODY: string[]` (three lines: checked from the venue's own website; the nearest ones that fit your time and budget; nearest first). Final words after ux-copy/humanizer.
  - `PlacesNearYou` props: `{ item: PlanItem; onTap: (placeId: string | null) => void }`. Renders heading + ⓘ (opens a `Sheet` with `HOW_TITLE`/`HOW_BODY` and a link to `/how-bestie-picks-places`), rows `name · area · {km} km` each an external link to `mapsUrl` (`target="_blank" rel="noopener"`), or for scope `none` the `NONE_LINE` and a `SEARCH_LABEL` link.
  - For a place item (`placeScope !== null`), `fromServerPlan` sets `venue: ''` and `links: []` (no `presentOption` venue); the card shows `PlacesNearYou` in place of the MapPin line, plus `travelLine` when `travelMin > 0`.
  - In the done `Reveal`, below "How did it feel?", for a place item with places: a one-tap chip row `WENT_QUESTION` with each venue name and `ELSEWHERE`; tapping selects (tap again clears) via `bestie.went`. No reminder, no badge, no blocking.

- [ ] **Step 1: Write the failing tests**:
  - `serverPlan.test.ts`: `'a place Suggestion carries its places and no typed-in venue'` — `venue === ''`, `places` passed through, `links` empty; a home item still gets its `presentOption` venue.
  - `placesCopy.test.ts`: `'no Member copy names a price, Ad, paid or Ren'` — none of the strings match `/AED|\d+\s*dirham|Ad\b|paid|Ren/i`; `travelLine(20) === '+ about 20 min travel'`.
- [ ] **Step 2: Run** `npx -y pnpm@10.34.3 test src/app/wellness/bestie`. Expected: FAIL.
- [ ] **Step 3: Implement** to the Interfaces, in the current look (DEC-039/040 classes as in `DayScreen.tsx`).
- [ ] **Step 4: Run** the tests. Expected: PASS.
- [ ] **Step 5: Check in the browser** (`preview_start`, mobile preset, stubbed plan with a reformer Suggestion near the Marina and one Mirdif plan): heading, three rows, ⓘ sheet, travel line, the `none` line and search link, the "Where did you go?" row after a tick. Screenshot both.
- [ ] **Step 6: Commit** `git commit -m "feat(bestie): Places near you on the plan card"`.

### Task 7: Visitors, the public page and the Overture credit

**Files:**
- Modify: `src/app/wellness/bestie/engine.ts` (`present` :251 stops calling `pickVenue`; `why`-line ":247" drops "One of Ren's picks")
- Delete: `src/app/wellness/bestie/venues.ts`
- Modify: `src/app/wellness/bestie/engine.test.ts`
- Create: `src/app/wellness/pages/HowBestiePicksPlacesPage.tsx`
- Modify: `src/app/wellness/WellnessSite.tsx` (route `/how-bestie-picks-places` next to `/privacy` :149), `src/app/wellness/paths.ts`, `src/app/wellness/pages/PrivacyPage.tsx` (one line: "Venue data: Overture Maps Foundation")

**Interfaces:**
- Consumes: `HOW_TITLE`, `HOW_BODY` from `placesCopy.ts` (Task 6), so the sheet and the page say the same thing.
- Produces: visitor place cards show `o.place(area)` (e.g. "Reformer studio near Dubai Marina") and the line "Join to see places near you"; no venue names anywhere for visitors.

- [ ] **Step 1: Write the failing tests** in `engine.test.ts`: `'visitor plans name no venue and never say Ren'` — across the input grid, no `venue` matches any name previously in `venues.ts` (copy the 53 names into the test as a fixture before deleting the file) and no `why` contains `Ren`.
- [ ] **Step 2: Run** `npx -y pnpm@10.34.3 test src/app/wellness/bestie/engine.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement**; delete `venues.ts`; add the page and route.
- [ ] **Step 4: Run** `npx -y pnpm@10.34.3 test` and `npx -y pnpm@10.34.3 build`. Expected: PASS, build succeeds.
- [ ] **Step 5: Commit** `git commit -m "feat(bestie): visitors see no named venues; How Bestie picks places page"`.

### Task 8: Admin: demand and stale prices

**Files:**
- Create: `supabase/functions/admin/placeDemand.ts` (+ `placeDemand.test.ts`)
- Modify: `supabase/functions/admin/app.ts` (routes beside `/admin/catalogue/*` at :216), `supabase/functions/admin/index.tsx` (deps)
- Modify: `src/app/wellness/functionClient/admin.ts` (+ test)
- Create: `src/app/admin/catalogue/DemandView.tsx`
- Modify: the Admin Catalogue screen to add a "Demand" and a "Prices going stale" section (the screen that renders `ListView.tsx`)

**Interfaces:**
- Produces:
  - `GET /admin/catalogue/demand?weeks=4` → `{ data: { weekStart: string; activity: string; area: string; shown: number | null; taps: number | null; went: number | null; members: number | null }[] }`. Counts per ISO week (Dubai), activity title, Check-in area. When distinct Members in the cell < 5, `shown`, `taps`, `went` and `members` are all null and the UI prints "fewer than 5".
  - `GET /admin/catalogue/stale-prices` → `{ data: { placeId: string; placeName: string; activity: string; priceCheckedAt: string; days: number }[] }` for approved activities with `price_checked_at` older than **45** days, oldest first.
  - `export const DEMAND_SQL`, `export const STALE_SQL`, `export const K_MIN = 5`, `export const STALE_DAYS = 45`.

- [ ] **Step 1: Write the failing tests** in `placeDemand.test.ts`: `'a cell with 4 Members is hidden, 5 is shown'`; `'stale lists only approved activities over 45 days, oldest first'`; both routes require admin (`requireAdmin`).
- [ ] **Step 2: Run** `npx -y pnpm@10.34.3 test supabase/functions/admin/placeDemand.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** handlers, routes, client methods and the two Admin sections.
- [ ] **Step 4: Run** `npx -y pnpm@10.34.3 test`. Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(admin): place demand with a 5-Member floor, and prices going stale"`.

### Task 9: Whole-branch check and staging hand-off

**Files:** none new.

- [ ] **Step 1: Run** `npx -y pnpm@10.34.3 test`, `bash supabase/twin/run.sh`, `npx -y pnpm@10.34.3 build`. Expected: all pass.
- [ ] **Step 2: Read-only check on live** (`lemtlurqzmjdahbhunhz`): for each Member area of the last 30 days, how many place activities would get `nearby` today with `price_checked_at` = backfilled values. Record the numbers in the PR body.
- [ ] **Step 3: Run the copy** through ux-copy and humanizer; list the final strings for Ren.
- [ ] **Step 4: Stop.** Pushing, staging, applying the migration on live and deploying `server`/`admin` are Khairul's go-ahead.
