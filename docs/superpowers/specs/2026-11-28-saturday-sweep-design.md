# The Saturday sweep (design)

**Date:** 2026-11-28 · **Status:** draft, awaiting Khairul's approval · **Part of:** #100 piece 4, step 3 (day plan revamp, step 2)
**Builds on:**
- `2026-11-22-day-plan-revamp-design.md` (the Catalogue, the sweep's first shape);
- `2026-11-27-catalogue-review-design.md` (the data shape, DEC-023);
- `2026-11-28-catalogue-review-screen-design.md` (Ren's screen, DEC-024 and DEC-025; live since 11-28).

Where this document changes any of them, it says so.

## Intent

Every Saturday the sweep finds what is new or changed around Dubai: places to eat, places to move, wellness places, events and happenings, and fresh recipes, podcasts and videos. It hands them to Ren's Catalogue screen, which is already live, so she can approve what fits. Bestie can then suggest real places. This is the step that fills the Catalogue, and the `bestie-5` engine's switch-over waits on it.

**It must cost nothing while Oriri has no traction** (Khairul, 2026-11-28). Every paid service it touches is capped inside its free allowance, and the AI work runs on Khairul's Claude plan, not the paid API.

## Decided with Khairul (2026-11-28)

- **The sweep runs as a weekly Claude Code task in the cloud, on Khairul's Claude plan.** It reads the web itself. Khairul ruled out running it on his PC (option C) because it would stop when he travels.
- **Discovery comes from curated sites (Khairul's list, below),** read with **Firecrawl** for pages that need JavaScript and with plain fetching for the rest.
- **Approach A:** the cloud task never touches the database. It hands each find to a narrow **sweep door** in the `admin` function, which checks it, matches it to Google and writes it.
- **At most 30 finds per run** for Ren to review. They are chosen in this order: events first (they expire), then places in the Home areas where Members live, then everything else. The rest wait for a later week.
- **Prices are internal only.** They let Bestie check that a Suggestion fits the budget she entered.
  - **Members never see a price, from any source.** A Suggestion reads like "Yoga class at [studio], 1 hour".
  - **Naming the venue is fine for now.** Khairul is a little unsure about it, so the engine keeps it behind one switch.
  - **This holds from now, not only from `bestie-5`** (Khairul, 2026-11-28). Today's Day plan stops showing AED figures, and the change ships with the sweep (§6). Ren still sees prices on her review cards.
- **A cleared position keeps a place approved** (the 11-27 open question).
  - When a Google-sourced place's stored position passes the allowed age and is cleared, the place stays `approved`. The engine simply skips it until a run refreshes the position.
  - This changes DEC-023 §8. The live check `places_approved_has_coords` is dropped, because an approved place may now lack a position.

## Goals

- **Each Saturday,** up to 30 well-chosen finds wait in Ren's list, each with the facts her card needs.
- **Places Ren has approved stay fresh.** Their hours, prices, closures and Google position are refreshed each run without review. Every change is logged in `catalogue_changes`, so a run can be undone.
- **Recipes, podcasts and videos are refreshed** and screened automatically. Anything that fails the screen is `held` for Ren.
- **The run is visible to Ren** under "This week's run". A failed run says it stopped. A bad run can be undone, which is live already.
- **$0 to run,** with a cap on every service.

## Non-goals

- **The `bestie-5` engine, the radius rule and the Whole day chip.** They are step 4 (DEC-023 §6). This design only fixes the price rule that engine must follow.
- **Learning from reject reasons.** They are recorded already, and using them comes later.
- **Adding places by hand** in Admin. That's its own later design.
- **A daily sweep.**
- **Venues adding themselves.**

## Anti-goals (a failure even if it works)

- **Copying another site's editorial work.** No reviews, ratings, descriptions, photos or "best of" wording from a listing site is stored or shown. Listing sites give only facts: the name, area, website, an event's date and its link.
- **Reading a site whose robots.txt or terms forbid automated access.** Zomato is out already (its robots.txt blocks everything, Claude included).
- **Hiding a problem behind a page that worked.** A run whose sources mostly failed must not look like a quiet week. Its counts say what failed.
- **A cloud task that can write anything beyond finds.** The door accepts only find-shaped facts, and only into `pending`.
- **Spending money,** even by accident. Every cap is enforced in code, not just written in the prompt.
- **A price reaching a Member.**
- **Member-facing words like "healthy", "clean" or "guilt-free"** about food (voice rules, unchanged).

## Constraints

- **Live is shared** (`lemtlurqzmjdahbhunhz`). Migrations are additive, with `lock_timeout`. Nothing is applied or deployed without Khairul's yes.
- **Google terms (DEC-023):** keep the place ID; refresh lat/lng within 30 days; store no photos or reviews.
- **Google cost:** each match is one Text Search call, plus a Place Details call for refreshes.
  - These are reserved through the live `bestie.reserve_google_calls`, under new kinds with their own caps inside Google's free monthly allowance. The builder confirms the current free amounts before shipping; the 11-28 price check found 5,000 free a month for the Text Search fields we need.
  - The card's caps (`details` 900, `photo` 900, `map` 9,000) are shared with refreshes. Refreshes use their own kind, so a big run can't starve Ren's cards.
- **Firecrawl's free plan** is 1,000 page reads a month, it resets monthly, and it needs no card ([pricing](https://www.firecrawl.dev/pricing)). The sweep caps itself at **200 reads per run**. Plain fetching is used first, and Firecrawl only when a page needs JavaScript.
- **Claude plan limits:** one run must fit comfortably in a single scheduled task on Khairul's plan. Expected size: about 15 sources, up to 30 finds, and about 30 venue websites.
- **Content sources are unchanged from 11-22:**
  - Recipes from Spoonacular, on its free daily allowance.
  - Podcasts from Podcast Index, which is free.
  - Videos from the YouTube Data API, on its free quota. A `YOUTUBE_API_KEY` secret already exists.
  - They are screened against the voice rules.
- **Today's data stays valid:** the 29 activities and the FINGERPRINTS test are untouched. Today's engine changes only in what it *shows*: no prices (§6). It doesn't change what it picks.

## Sources (Khairul's list, 2026-11-28)

Each site is enabled only after the builder has checked its robots.txt and terms of use for automated reading. A site that forbids it is dropped and the design notes why. On 11-28 robots.txt allowed every site below except Zomato.

| Kind | Sites | What the sweep takes |
|---|---|---|
| Places to eat | Time Out Dubai (food & drink), SquareMeal UAE, Michelin Guide (Dubai) | Venue name, area, website |
| Wellness | Fresha, BookBeauty (spa & wellness), Privilee, BookRetreats (Dubai), The Wellbeing Voice directory, Beutics | Venue name, area, website, what it offers |
| Workout classes | Mindbody Explore, Bodify, Reshape, GetFit DXB | Studio name, area, website, class types |
| Events and happenings | Platinumlist (Dubai), Visit Dubai events calendar (leisure), Happening.ae, Dubai Night | Title, venue, date or "time remark", end date, event link |
| ~~Zomato~~ | Dropped: robots.txt disallows all automated readers | — |

**Prices, dishes and "why it fits" signals come only from the venue's own website** (DEC-023 §3), never from a listing site.

## Approaches

**Where the AI work runs** (picked: Khairul's Claude plan)

| | Approach | Trade-off |
|---|---|---|
| Paid API on our servers, with a capped monthly budget | Simplest and most reliable | A few dollars a month, which isn't $0 |
| **Scheduled Claude Code task in the cloud, on Khairul's plan (chosen)** | $0 | More moving parts; bounded by the plan's limits |
| Scheduled task on Khairul's PC | Nothing runs in the cloud | Stops whenever the PC is off, for example when he travels |

**How finds get into the database** (picked: A)

| | Approach | Trade-off |
|---|---|---|
| **A. A narrow sweep door in `admin` (chosen)** | Every write passes our own checks; the cloud task holds one door-only secret | One more route to build and test |
| B. The task writes to the database directly | Least to build | An AI task in the cloud would hold a key to the whole live database |
| C. As A, run on Khairul's PC | No cloud | Only runs when the PC is on |

## The design

### 1. The weekly run, end to end

1. **The schedule** starts the cloud task every **Saturday at 05:00 Dubai time**, so finds are ready that morning. *(My call.)*
2. **The task opens a run:** `POST /admin/sweep/runs` → `{ runId }`. That creates a `catalogue_runs` row with `status = 'running'` and the model name.
3. **The task reads its sources** in the order events, places, content. It counts its Firecrawl reads and stops before 200.
   - It reads only list pages and venue pages. It never logs in, never fills in forms, and never goes around a block.
   - A source that fails is noted, and the run carries on.
4. **The task builds candidates.** For each venue or event it:
   - pulls the facts;
   - visits the venue's own website for prices per person, durations, dishes and signals;
   - tags each with one of today's activities. It never creates a new kind (DEC-023 §8), so a venue that fits none is skipped.
5. **The task picks the 30.**
   - It first asks the door which candidates are already known (§3, the "known" check), so it doesn't re-propose them.
   - Then it ranks: events, then places in the Home areas with the most Members (from §3's area counts), then the rest.
6. **The task posts each find** to the door (§2). The door answers `added`, `known`, `refused` (with a reason) or `capped`.
7. **The task refreshes approved places:**
   - It asks the door for the list of approved places that are due, meaning older than 7 days.
   - The door itself re-reads Google for their positions and hours. The task re-reads each venue's site for prices.
   - It posts changes. The door applies them without review and logs each one in `catalogue_changes` with its old and new values.
8. **The task refreshes content:** recipes, podcasts and videos.
   - The door's screen checks each one: words that are passed go straight in, and anything that fails is `held` (11-22, unchanged).
   - The task's AI does the voice-rule check. The door re-checks a fixed list of banned words as a backstop. *(My call.)*
9. **The task closes the run:** `POST /admin/sweep/runs/:id/finish` with `{ counts, error? }`.
   - The door writes `counts` in the fixed shape `{ found, changed, closed, held, failed }` (DEC-024), plus `finished_at` and `status`.
   - If the task never finishes, a run still `running` after 6 hours is marked `failed` by the daily job (§5).

### 2. The sweep door (`admin` function)

- **Auth:** a separate secret, `SWEEP_TOKEN` (32 random bytes, stored as a Supabase secret and in the cloud task's environment), sent as a bearer token. It opens only the `/admin/sweep/*` routes. Admin sign-in doesn't open them, and this token opens nothing else.
- **Routes:**
  - open a run;
  - "known" check;
  - area counts;
  - post a place find;
  - post an event find;
  - due-for-refresh list;
  - post a refresh;
  - post content;
  - finish a run.
  - Exact shapes are left to the builder.
- **What a place find carries:**
  - name, area text and website (https only);
  - the source page link (one of the enabled sites);
  - activities: existing slug, price min/max per person, minutes, price source link (https only);
  - signals: kind, ≤140 characters, evidence link to the venue's own site;
  - opening hours, if the venue's site gives them.
- **What the door does with a place find:**
  1. **Validates** every field against the live checks: lengths, https, the price range rules, known activity slugs, and the source on the enabled list.
  2. **Matches it to Google** using Text Search on name + "Dubai" + area, with the Essentials/Pro fields for id, name, location and maps link. One call is reserved under the new kind `search`.
     - It accepts a match only when the name is close and the place is in Dubai.
     - With no match it refuses `noGoogleMatch`, and the find isn't stored. *(My call. Ren can't judge a place she can't see on a map. Adding by hand is the later path.)*
  3. **Checks Google's answer against what we already know:**
     - an approved or pending place: `known`, plus any new activity is added as a pending `place_activities` row (a find in its own right);
     - a rejected place: follow DEC-023 §8 (stays rejected, except `bad_run`, or `closed` now open, which go back to `pending`).
  4. **Refuses** with `mealTooDear` when a place to eat has no fitting dish at or under AED 300 per person (DEC-023 §7).
  5. **Writes** `places` (source `google`, place ID, position, `run_id`), `place_activities` (`pending`) and `place_signals` in one transaction.
  6. **Counts toward the run's 30.** Once 30 finds are stored, further finds get `capped`.
- **What the door does with an event find:**
  - It validates the title (≤200), time remark (≤60), end date (today or later) and the https event link.
  - It links the event to a place when the venue matches a known place.
  - It writes a `catalogue_items` row (`pending`, `run_id`, `source_url`). It also counts toward the 30.
- **Price rule:** the door stores prices as given. They are read only by Ren's card and the engine's budget fit, never by anything a Member sees (see §6).

### 3. Ranking inputs the door provides

- **Area counts:** the number of Members per Home area, as counts only, with no names or ids, so the task can rank. *(My call.)*
- **"Known" check:** given candidate names and websites, the door says which are already known, by matching the website domain or the normalised name. It returns a yes or no per candidate and never sends place data back.

### 4. Database changes (additive migration)

- **Drop the check `places_approved_has_coords`.** A cleared position keeps the place approved (Khairul, 11-28). The engine treats a place without a position as not usable.
- **New kinds for `google_usage`:** `search` (Text Search when matching, cap **4,000** a month) and `refresh` (Place Details for refreshes, cap **800** a month). *(My calls, inside the free allowance, to be confirmed by the builder.)*
- **A per-run find counter**, either derived from rows with that `run_id` or a column on `catalogue_runs`. Left to the builder.
- **`catalogue_runs.sources jsonb`:** the per-source result (`ok`, `failed`, `skipped: terms`), so a failed source is visible. *(My call.)*

### 5. The daily job

A small scheduled database job (pg_cron) runs daily at 03:00 Dubai time:
- **Clear expired positions:** for a Google-sourced place whose position was last refreshed more than 30 days ago, it clears `lat`/`lng` (DEC-023 §8). The place keeps its status (Khairul, 11-28).
- **Close a stuck run:** a run still `running` after 6 hours is marked `failed` with the error "The run didn't finish."
- **Retire ended events:** none needed. The engine already ignores an event once `ends_on` has passed.

### 6. The price rule for Bestie (today's app now, and `bestie-5`)

**Today's app (ships with the sweep, Khairul 2026-11-28):**
- The Day plan's Suggestion card stops showing the AED figure (`DayScreen.tsx`, the `money(o.costAed)` line). The builder also checks every other Member-facing place a Catalogue price could appear, such as swap, the morning wrap-up, the shared Status page and the why-lines, and removes it.
- The budget fit keeps using `cost_aed` behind the scenes, unchanged.
- **Sweep events reach today's engine once Ren approves them,** because `catalogue()` reads approved, unexpired items. That is now fine: they carry no visible price.

**`bestie-5`:**

- **Members never see a price.** Suggestion cards, plan text, why-lines and shared Status pages carry the activity, the venue name and the duration, never an AED figure from the Catalogue.
- **Prices are used only for the budget fit:** an activity fits when the anchor place's price range top is within her remaining budget (11-22 design).
- **The venue name sits behind one setting** (`showVenueName`, default on), so it can be turned off without a release. *(My call, because Khairul is unsure.)*
- **A test** in the engine suite checks that no Member-facing text contains a Catalogue price. A matching test covers today's Day plan.

### 7. Calls settled after the builder check (Claude, 2026-11-28)

- **An event's engine fields are tagged by the task's AI, and the door checks them.** These are `pillars` (1–2), `kind`, `energy_fit`, `intensity`, `duration_min`, and `cost_aed`, the per-person ticket price from the event's own page, internal only. When the event page shows no price, the find is refused with `noPrice`, so a paid event never looks free. Ren's Edit stays as it is; she can reject a wrongly tagged event with "Not a fit".
- **When a run is `failed` or `done`:**
  - It is `failed` only when the task reports an error it couldn't recover from, or when no source could be read at all. Otherwise it is `done`.
  - `counts.failed` counts sources that couldn't be read plus refreshes that failed.
  - Ren's "This week's run" gains one line listing the sources it couldn't read ("Couldn't read: Fresha, Mindbody"), taken from `catalogue_runs.sources`. This small screen change is part of this build.
- **Content (recipes, podcasts, videos):**
  - The door fetches the candidates with its own Supabase secrets (`YOUTUBE_API_KEY`, plus new free keys for Spoonacular and Podcast Index). The cloud task only screens them against the voice rules and posts its verdicts. No content key goes into the cloud environment.
  - `content_items` gains a `run_id`. `undo_catalogue_run` is extended to set content from that run back to `held`, so a bad run's content can be taken back. This is the one live function this build replaces, with twin tests.
- **The "known" check:** approved, pending and rejected places all count as known, except a place rejected as `bad_run`, or as `closed` whose source now reports it open. Those two come back as "not known", so DEC-023 §8's return path can work.

### 8. Setting it up (Khairul's steps, at release)

1. Create a Firecrawl account on the free plan and copy its API key. Also create free Spoonacular and Podcast Index keys, which go into Supabase as secrets.
2. Add the Supabase secret `SWEEP_TOKEN`. The builder generates the value and hands it over privately, never in a commit.
3. Create the scheduled cloud task (routine) on Khairul's Claude account:
   - The prompt and instructions live in the repo, at `docs/sweep/` or similar. The routine prompt only points at them.
   - Environment: `SWEEP_TOKEN`, `FIRECRAWL_API_KEY` and the door's base URL.
   - Schedule: Saturdays at 05:00 Dubai time.
4. **A first, smaller run,** capped at 10 finds, by hand, with Khairul and Ren watching before the schedule is switched on. *(My call.)*

## Left to the builder

- **The exact door routes and JSON, and the migration file names.**
- **The terms check per site,** recorded in the design before each site is enabled.
- **How the task tells a JavaScript-only page apart,** to choose between Firecrawl and plain fetch.
- **The Google match rule in detail:** the name-similarity threshold and the Dubai bounds.
- **The task's instructions file:** source order, extraction rules, the activity-slug list, the voice rules for the content screen, and the read and find budgets.
- **Twin and Vitest tests:**
  - the door refuses everything outside find shapes;
  - the token opens nothing else;
  - the 30 cap and the Google reservations hold under repeated posts;
  - a refresh logs old and new values;
  - the daily job clears positions without touching status;
  - a stuck run is closed.
- **Confirming** Google's current free amounts for Text Search and Place Details, and Spoonacular's free allowance.

## Related decisions

- 11-22: weekly sweep, official sources plus AI tagging, Admin approves.
- 11-27 (DEC-023): the data shape, places to eat, approach C, the 30-day position rule.
- 11-28 (DEC-024/025): Ren's screen, Google kept free, undo.
- 11-28 (this document): hide prices from Members now; Claude plan, curated sources read with Firecrawl, the sweep door, 30 finds a run, prices internal only, a cleared position keeps approval.
