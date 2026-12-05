# Growing the Catalogue: Overture, Ren's links and Member suggestions (design)

Status: draft for Khairul's approval, 2026-12-05. It builds on the Saturday sweep (`2026-11-28-saturday-sweep-design.md`, DEC-026 to DEC-035) and changes it where it says so.

## Intent

The Catalogue fills too slowly. The sweep's listing sites are almost all closed to us: 11 of 17 forbid automated reading, and the one that works, The Wellbeing Voice, has only 20 listings. Two scheduled runs have found 0 places. Khairul (2026-12-05): "We can't wait weekly just to get very low list of items." The goal is enough approved places, across all four Pillars and especially in the areas where Members live, that Bestie can suggest real places near each Member.

Three routes in, all feeding Ren's existing Catalogue:
1. **Overture Maps Places** for volume: an open, storable dataset of Dubai venues, each with its own website.
2. **Ren pastes a link** in Admin for a place she knows.
3. **Members suggest a spot** from the app.

## Decided with Khairul (2026-12-05)

- **Routes 1, 3 and 4** (Overture, Ren's links, Member suggestions). Google discovery is out: the Maps terms forbid it (ToS 3.2.3 (a), (b) and (d)(iii); vault note `google-places-terms-forbid-building-a-directory-from-it`).
- **A trusted lane.** Some venues go in without Ren's one-by-one review. She gets a list of what went in, and can remove any of it.
- **The trusted lane as proposed:** Overture confidence ≥ 0.7, a clear price on the venue's own site, exactly one clear activity, and a Google match in Dubai. Everything else goes to Ren's list. **Meals start in Ren's list.**
- **Overture's position replaces Google's,** and opening hours come only from the venue's own site.
- **Approach A: one intake queue, worked through every morning.** This replaces the sweep design's non-goal "a daily sweep" (DEC-026).

## Goals

- **Volume.** Each morning, up to about 20 new approved or pending places, Member areas first, until the queue is worked through. The first months should reach hundreds of approved places across Move, Mindset and Meal venues.
- **Ren's links are priced by the next morning.** Member suggestions reach Ren's list by the next morning.
- **Ren sees everything that went in without her**, and one tap removes it.
- **Comply with Google's terms.** Store nothing from Google except the place ID. This fixes the two current breaches before any place is stored: Google opening hours saved by a refresh, and Google positions kept with no 30-day limit.
- **$0 to run**, with every cap enforced in code.

## Non-goals

- **The `bestie-5` engine.** Approved places don't reach a Member's Day plan until that engine ships (DEC-023 §6). This design fills the Catalogue it will read.
- **Events.** There is no working event source (sweep run 12-05). Event finds stay in the door, but nothing feeds them.
- **Telling a Member when her suggestion is approved.** A later step.
- **Venues adding themselves**, and paid listings.
- **Meals in the trusted lane at launch** (Khairul).

## Anti-goals (a failure even if it works)

- **A place a Member would find wrong or unsafe going in unseen.** The trusted lane must be narrow, testable and switchable off per activity.
- **Storing Google content** beyond the place ID: names, addresses, hours or positions.
- **Storing anything from a site whose terms forbid it.** Overture is the only bulk source. Pasted and suggested links lead only to the venue's own site.
- **The AI deciding what goes in unseen.** The trusted lane is decided by code in the door from facts, never by the task's judgement.
- **A Member suggestion box that becomes a way to spam, harvest or contact.** It is rate-limited, signed-in only, and goes only to Ren.
- **A price reaching a Member** (unchanged).
- **Spending money.**

## Constraints

- **Live is shared** (`lemtlurqzmjdahbhunhz`). Migrations are additive, with `lock_timeout`. Nothing is applied or deployed without Khairul's yes.
- **Firecrawl free plan:** 1,000 reads a month. The daily run caps itself at **30 reads**, and plain fetches are always tried first.
- **Google:** Text Search for the match (cap `search` 4,000 a month, unchanged). Refreshes stop reading Google positions and hours (below), so Place Details is used only by Ren's live card.
- **Claude plan:** one run a day must fit easily in a scheduled task (about 20 venue sites a day).
- **Overture licence:** CDLA-Permissive-2.0 and Apache-2.0 (Foursquare records), with no share-alike. Credit "Overture Maps Foundation" in the privacy and credits text, and keep Foursquare's notice. Vault note: `overture-places-is-an-open-venue-list`.
- **Today's data stays valid.** The 29 activities, the 13 place slugs and the FINGERPRINTS test are untouched.

## Approaches

- **A. One intake queue, worked through daily (chosen).** Every candidate goes into one queue, whichever route it came from. The cloud task runs every morning, works through the queue in priority order, and posts finds to the existing door. The door decides trusted lane or Ren's list. It removes the weekly wait and reuses the door, its checks, Ren's review and undo.
- **B. Keep the weekly sweep and swap its source to Overture.** This is the smallest change, but a pasted link waits up to 6 days and growth stays weekly. Rejected for that reason.
- **C. Price pasted links instantly on our server.** Judging fit and price needs an AI. On our server that means the paid API, which breaks $0. Ruled out.

## The design

### 1. The intake queue (new table `bestie.catalogue_intake`)

One row per candidate venue. Fields:
- `route`: `overture`, `ren` or `member`.
- `priority`: `ren` 1, `member` 2, `overture` 3. Within Overture, venues in Member areas come first.
- `name`, `website` (https; required for Overture rows), `area` (the Home area name, from §4), `lat` and `lng` (from Overture only), `overture_id`, `overture_category` and `overture_confidence`.
- For Ren and Member rows: `submitted_by` and `note` (≤ 280 characters).
- `state`: `queued`, `taken`, `done`, `dropped` or `failed`. Plus `outcome` (`trusted`, `pending`, `known` or the refusal reason), `tries` and timestamps.
- Unique on `overture_id`. A website already in the queue or in `places` is not queued again.
- RLS on and forced. Only the `admin` function's service role touches it.

### 2. Filling the queue

- **Overture, monthly (task-side).** On the first daily run after a new Overture release:
  - The task finds the release in the STAC catalogue. It installs DuckDB in its sandbox and reads Dubai's box from the public S3 Parquet.
  - It keeps places that meet all of these: open; `confidence` ≥ 0.5; a website; a category on our list (§3).
  - It posts them in batches to a new door route `POST /admin/sweep/intake` (fields as in §1, at most 500 per call). The door upserts by `overture_id`.
  - Rows from 0.5 to 0.7 can only ever reach Ren's list (§5). *(My call: it keeps the queue wide while the lane stays narrow.)*
  - **The first import is by hand**, with Khairul watching, the same way the sweep's first run was.
- **Ren's links.** Admin → Catalogue gets an "Add a place" box: the venue's website link plus an optional note. A new `admin` route (Ren's sign-in) queues it with priority 1.
- **Member suggestions.** The Bestie tab gets a quiet "Know a good spot?" link under today's plan. It opens a small form with three fields:
  1. the place's name;
  2. **its website (required)**, with the hint "the place's own website, not Instagram or a delivery app";
  3. its area (the Home areas list);
  4. which Pillar it's for.

  A new `make-server` route queues it with priority 2. Its limits: Members only, 3 a day each, links https only. The form answers "Thanks, Ren will take a look." *(My call.)*
  - **The task never searches the web for a site**, because search result pages are listing pages. A link to Instagram, Facebook, Linktree, a delivery app or a listing site is turned away by the form. If one gets through anyway, the task drops it with the reason "no own website". *(My call.)*

### 3. The categories we take from Overture

Overture category → our activity slugs, as a candidate hint. The task still confirms the fit from the venue's own site:
- `yoga_studio` → `yoga` and `hotclass`
- `pilates_studio` → `reformer` and `hotclass`
- `gym` and `fitness_studio` → `strength` and `hotclass` (coached classes only)
- `swimming_pool` → `swim`
- `spa` → `spa`, `massage` and `sauna`
- `sauna` → `sauna`
- `health_food_restaurant`, `poke_restaurant`, `vegan_restaurant`, `vegetarian_restaurant`, `salad_restaurant`, `breakfast_and_brunch_restaurant` and `cafe` → `bowl`, `brunch`, `lunch` and `juice`

Plain `restaurant` and the cuisine categories are left out at first, because there are too many of them and they are mostly a poor fit. Sound baths have no category: they come from Ren's links and Member suggestions. The builder confirms these names against the current Overture taxonomy, since `categories` was replaced by `taxonomy` in September 2026.

### 4. Areas

The Home area names Members choose are the ranking key, and they are the area on every place.
- A new small table `bestie.area_centres` holds one centre point and radius per Home area. It is seeded by the builder, and Ren can edit it.
- A venue's area is the nearest centre within its radius, worked out from Overture's coordinates, which is allowed. Google's coordinates are never used for this, because ToS 3.2.3(c)(iv) forbids it.
- A venue outside every radius gets "Dubai (other)". It is still eligible, just ranked last.

### 5. The daily run

The schedule moves from Saturdays to **every day at 05:00 Dubai** (`0 1 * * *`). One run a day, with its own `catalogue_runs` row, as today.

1. **Open the run** (unchanged).
2. **Monthly Overture import,** if a new release is out (§2).
3. **Take work:** `GET /admin/sweep/intake/next?limit=25`. The door marks those rows `taken` for this run. Rows still `taken` after 6 hours go back to `queued`, and after 3 tries they become `failed`.
4. **For each row,** the task:
   - reads the venue's own site (plain fetch first; Firecrawl within the daily 30);
   - confirms the activity slug(s), price per person, duration and opening hours;
   - for a meal, finds the cheapest fitting dish (menus can be PDFs, which Firecrawl reads).

   It then posts a place find to the door, as today, adding `intakeId`. If nothing can be posted, it reports the row as dropped, with a reason, through `POST /admin/sweep/intake/:id/drop`.
5. **The door decides the lane** (§6) and answers `trusted`, `added` (pending for Ren), `known` or a refusal. It records the outcome on the intake row.
6. **Refresh approved places due** (older than 7 days), as today, minus Google's position and hours (§7).
7. **Content refresh:** recipes, podcasts and videos, **on Saturdays only**, unchanged.
8. **Finish the run.** `counts` gains `trusted`. The finish call's `sources` keeps today's keys, plus `overture`, `ren` and `member`.

Caps per run, enforced by the door: **at most 20 trusted and 10 pending a day**, and the existing 30-a-run finds cap becomes the sum of the two. *(My call: about 70 a week for Ren to review at most, and she can see the queue's size.)*

### 6. The trusted lane (in the door, in code)

A place find goes in as **approved** when **all** of these hold:
1. **The route** is `overture` with confidence ≥ 0.7, or `ren`. A link Ren chose stands in for the confidence. Member suggestions never take the trusted lane.
2. **One activity.** Exactly one slug, and it is in the trusted set. The trusted set starts as `yoga`, `reformer`, `hotclass`, `strength`, `swim`, `sauna`, `soundbath`, `massage` and `spaday`, with **no meals** (Khairul).
3. **A clear price.** `priceSource` is a page on the venue's own host, the price range is within the live rules, and `max ≤ 2 × min` (a tight range).
4. **A Google match in Dubai** (the existing match, unchanged).
5. **The place is new.** It is not `known`, not rejected, and not closed.

Otherwise it goes in as **pending**, for Ren as today.

- **No Google match is no longer a refusal.** It now sends the venue to Ren's list, never the trusted lane, because "everything else goes to Ren's list". These places are stored with `source = 'overture'` (a new value for the `places.source` check) and `source_id` = the Overture id. Ren's link rows with no Overture match use `source = 'manual'` and the website as `source_id`.
  - Every path that assumes a Google id learns the new sources: `sweep_add_place`, the "known" check, the refresh query, and Ren's live card. The live card shows "Not on Google: check the venue's own site" plus a link, for a place with no Google id.
  - This is *my call*. Without it, every venue Google's name-matching misses would be lost.

- **The trusted set is a per-slug switch in Admin** ("Goes in without review"), stored in a small `bestie.trusted_slugs` table. Ren or Khairul can turn a slug off, and turning meals on later is just a switch. *(My call.)*
- **Undo.** Undoing a run also rejects that run's trusted approvals, with reason `bad_run`. A later run may bring them back, as with any `bad_run`. Remove (§8) needs a new "reject an approved place" function, and undo uses it too. This is *my call*: one bad run must be one tap to clear.
- **Records.** A trusted approval sets `status = 'approved'` with `approved_by` null. It writes a `catalogue_reviews` row with decision `approved`, `decided_by` null and note `trusted lane`, so the record shows who decided. The builder may add a clearer marker, such as a new `approved_via` column, if the append-only shape makes that cleaner.

### 7. Positions and hours (Google compliance fix)

- **On a new find,** the door stores **Overture's** `lat` and `lng` when the intake row has them.
- **Ren's links and Member suggestions** get matched to Overture before the task prices them:
  - The door looks up the queue's Overture rows, and `places.overture_id`, **by website host first, then by close name within 1.5 km of the chosen area's centre**.
  - A match brings Overture's id, position and category.
  - With no match, the place keeps the area that was chosen (§8, §9) and no position. It is still stored and reviewable, but the engine skips it until a later Overture release matches it.
  - This is *my call*. Overture lists most venues, so most links will match.
- **The `sweep_daily` 30-day position clearing applies only to Google-sourced positions.** It skips any place with an `overture_id`.
- `source` stays `google`, with the Google place ID as `source_id`, so Ren's live card keeps working. A new column, `places.overture_id`, records the Overture source.
- **On a refresh,** the door stops reading Google's location and hours. It reads only `businessStatus` (for `closed`), via Place Details with the Essentials or Pro fields that give it. The builder checks which tier that field triggers. Hours come only from the venue's own site, through the task.
- **A one-off cleanup in the migration:** clear any `lat`, `lng` or `opening_hours` that came from Google. Live has 0 places today, so this is a guard only.

### 8. Ren's screens (Admin → Catalogue)

- **"Add a place":** the website link, **its area** (a pick from the Home areas, plus "Dubai (other)"), a note and Add. Underneath: "We'll look it up tomorrow morning." The area is what the Overture match and the Google search use (§7).
- **"Went in without you":** the trusted approvals from the last 7 days, newest first. Each shows the name, area, activity and price. **Remove** asks one reject reason (the existing list) and sets the place to `rejected`. Every removal is counted per slug, and the slug's switch shows "removed 2 of the last 10".
- **"Queue":** counts by route and state, plus Ren's and Members' items with their outcome. A dropped item shows its reason (for example "no price on its own site").
- **Member suggestions in her pending list** carry a "Suggested by a Member" tag. The Member's name is not shown. Ren sees it in Members if she needs it. *(My call.)*

### 9. Member side

- **Only the "Know a good spot?" link and form** on the Bestie tab. Nothing else changes for Members.
- **Privacy:** the suggestion is stored with the Member's id. The privacy notice gains one line: suggestions are used only to add places to Oriri. The credits line names Overture Maps Foundation.

### 10. The task's instructions

`docs/sweep/README.md` is rewritten for the daily intake run: the Overture import, taking work, the per-row steps, dropping with reasons, and the Saturday-only content step. The rules that don't change:
- never read a listing site;
- prices only from the venue's own site;
- facts only;
- never get around a block;
- budgets are ceilings, not reasons to stop early.

`sources.md` gains an Overture row, `enabled` on licence grounds.

- **The daily run reads no listing sites at all**, The Wellbeing Voice included. Its 20 venues can be pasted by Ren. *(My call: it has given 0 finds in two runs.)*
- The door's "sourceUrl on an enabled listing host" check is replaced for intake finds. A find must carry an `intakeId` that is `taken` by this run, and its `priceSource` must be on the venue's own host. The old check stays for any event find.
- The finish call's listing-site keys stay accepted, and the task reports them as `skipped`.

### 11. Setting it up (Khairul's steps, at release)

1. Apply the migration (his yes).
2. Deploy `admin` and `make-server`.
3. Change the routine's cron to daily, and its prompt to the new README.
4. Run the first Overture import by hand and watch the first daily run.

**If the cloud task can't reach PyPI or Overture's S3** (its traffic goes through a network proxy), the monthly import moves to a **scheduled GitHub Action** in `Krackie8/oriri-web`. It runs DuckDB and posts to the same `POST /admin/sweep/intake` route with `SWEEP_TOKEN`, held as a repository secret. It stays $0 within the free Actions minutes. The first hand import checks which path works, before the plan's import step is built. *(My call.)*

## Left to the builder

- Exact route shapes, the queue's taking and locking SQL, and the `area_centres` seed values.
- The Overture taxonomy names (§3) against the current release, and the DuckDB query.
- Which Place Details tier gives `businessStatus` alone.
- Small calls: the slug is `spaday` (§3's "spa" means it); "within the live rules" means AED 0 to 5,000, plus the AED 300 meal cap; queue rows over the daily cap stay `queued` for the next day.
- Tests:
  - the trusted-lane rules, each rule failing alone;
  - the caps;
  - Member rate limits;
  - that no Google position or hours are ever written;
  - that Member suggestions never take the trusted lane.

## Related

- Sweep design: `2026-11-28-saturday-sweep-design.md`, and DEC-026 to DEC-035.
- Vault: `knowledge/gotchas/google-places-terms-forbid-building-a-directory-from-it`, `knowledge/reference/overture-places-is-an-open-venue-list`.
