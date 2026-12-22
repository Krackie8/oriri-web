# Design: a neutral venue shortlist on plan cards, ready for labelled ads later

**Date:** 2026-12-22 · **Status:** draft for Khairul's approval · **Engine:** `bestie-9` → `bestie-10`
**Builds on:** `2026-11-22-day-plan-revamp-design.md` (places half), DEC-026 (no prices for Members), DEC-047 (daily intake).
**Research:** vault `projects/oriri/research/2026-12-22-places-and-partners-expert-review.md` (marketplace, UAE rules, data model).

## Why

The daily run has approved 46 real Dubai venues (massage 16, brunch 10, yoga 7, reformer 6, lunch 6, strength 4, a few others), but no Member sees any of them. Plans use made-up typical prices per activity, and cards name venues from a fixed list of 53 typed into the code (`src/app/wellness/bestie/venues.ts`), with Ren's picks always first and no label. That is the quiet favouring the 11-22 spec ruled out, and it gives brands free, unexplained exposure.

Khairul's constraints (2026-12-22):
1. Never show Members wrong information: prices, opening hours.
2. Brands will later pay to appear in Bestie. Nothing built now may make that impossible or untrustworthy.

Decision (Khairul, 2026-12-22): **a neutral shortlist.** Bestie names real approved venues by an open, fixed rule, labelled as not paid. A paid line, when it comes, is a separate, clearly labelled ad. Naming venues by a published rule is the product working, not promotion, and it is what gives a future ad line value.

## Goals

- A card for an activity that needs a venue shows **up to 3 approved venues near her**, nearest first, under the heading **"Places near you"** (Khairul, 2026-12-22: no "Not paid" wording for now).
- The plan's cost and time for that activity come from **real, recently checked venue prices** and travel, so the plan fits her budget and minutes honestly.
- **No price, opening hours or other venue facts shown by Oriri.** Each venue opens on its Google Maps page, where hours and details are Google's and current.
- The rules for any future paid placement are written in code and in a public page **before any partner exists**.
- From day one, log what each card showed and what she tapped, and ask where she went on Proof, so the first conversation with a venue has real numbers.

## Non-goals (now)

- Any paid or sponsored placement, partner tables, billing, a partner Admin.
- Venue pages inside Oriri, ratings, reviews, photos.
- Booking, perks or discount codes (perks may need a DET permit; check first).
- Changing *how* Bestie picks. Variety, rest-before-repeats, feelings and the Streak stay as `bestie-9` has them. What changes is the *numbers* a place-needing activity is fitted with (real cost, real minutes, travel), so some picks will change, and that is intended.
- Ren's favourites on the home page (DEC-037): untouched in this change.

## Anti-goals (a failure even if it works)

- A venue ranked up for any reason other than distance. No "Ren first", no rotation favouring anyone, no hand-picked order.
- A price, an opening time or a "now open" shown to a Member.
- A venue shown that is over her budget or her time once travel is counted.
- Demand numbers that let a venue identify a Member.

## Constraints

- **DEC-026 stays:** Members never see a price. Real prices are used only to fit the plan. Today the client still computes `priceLabel` and a total (`serverPlan.ts:39-49`); they must stay off screen.
- **Google terms:** only Google's place ID is stored (`places.source_id` for `source = 'google'`, 32 of 46). Maps URLs are free, need no key, and may be used commercially. Overture venues (14 of 46) have no Google ID.
- **Overture Places licence (CDLA-Permissive-2.0):** no duty on what we compute. When an Overture venue's name is shown, credit "Venue data: Overture Maps Foundation" in the app's About or privacy page.
- **PDPL:** ~15–20 Members, 8 in Dubai Marina. Any number shown to a venue is an aggregate of at least 5 distinct Members, by week or month, never per Member, never with mood or feelings.
- **Proof:** the Proof time gate and ring minutes use the activity's own minutes, never travel.

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| A | No names at all; a local price range and a Google Maps *search* link | Safe on brands, but an empty card she can't act on; Google sells ads on that exact search (her intent goes to rivals of future partners); breaks DEC-026 by showing a price. Rejected after review. |
| **B (chosen)** | **Neutral named shortlist, nearest first, "Not paid", no prices, each venue opens its own Maps page** | Useful and honest now; a future ad line is clearly different and worth paying for. Names brands for free, by an open rule. |
| C | The 11-22 spec's full `bestie-4` engine (whole-plan scoring) | Would undo `bestie-5` to `bestie-9`. Rejected; only its places rules are reused. |

## The design

### 1. Which venues can be shown (the eligibility rule)

For a Suggestion of an activity with `needs_place`, a venue is eligible when all hold:
- the place is `approved` (not pending, rejected or closed) and has coordinates;
- it offers that activity, and that `place_activities` row is itself `approved` (all 58 live rows are, 2026-12-22);
- it is **within 5 km** of the centre of her area for that Check-in (`bestie.area_centres`, `areas.ts` `NEARBY_KM`);
- its price for that activity was **checked within the last 60 days** (new column `place_activities.price_checked_at`, see 5);
- its price top (`price_max_aed`) fits **what is left of her budget after the rest of her plan**;
- the activity's minutes plus **travel there and back** fit what is left of her time. Travel = 3 min per km, at least 10 min, each way (existing `travelMin`).

Excluded always: anything a health authority regulates (physio, cupping, IV, clinics, "medical spa"). None are in the trusted activity set today; the rule is stated so the intake can never add one.

**Where this sits in the engine (Claude's call).** Real numbers are used *inside* the pick, not filled in afterwards. Before picking, for each place-needing activity the engine works out its nearby venues and their cost and time. The existing fit checks (the pick at `bestie.ts` ~678–687, new-for-you, swap alternatives) then use the cheapest-fitting venue's numbers instead of the catalogue's `costAed`/`durationMin`. After the plan's other picks are known, the shortlist is cut to the venues that fit what is left. A plan can therefore never run over her budget or time because of a venue.

**Minutes (Claude's call).** The activity's own minutes are the anchor venue's `place_activities.duration_min` when set (22 of 58 rows today), otherwise the catalogue's. That one number is shown on the card, fitted, snapshotted, and used by the Proof time gate and the ring. Travel is fitted and shown separately, never in Proof.

### 2. The shortlist and its order

- Up to **3** eligible venues, ordered by **distance only**, nearest first. Ties by name, A to Z.
- The nearest eligible venue is the **anchor**: its price top is the activity's cost in the plan, and its travel plus the activity's minutes is the activity's time. Cost and time therefore always come from one real place.
- The shortlist is computed when the plan is made and **saved on the Suggestion** (`suggestions.places_shown`, today unused, in order), with a snapshot of the anchor cost, activity minutes and travel minutes. A later price refresh never changes today's card.
- Swaps use the same rule.

### 3. When there is no eligible venue near her

**If checked venues exist within 5 km but none fits her budget or time** (Claude's call): the activity is **not a candidate** for that Check-in. Suggesting it would promise something she can't do for that money or time, against constraint 1.

**If no checked venue exists within 5 km at all**, the activity stays a candidate (variety matters more than a venue), using its catalogue cost and minutes as today. The card says **"We haven't checked places near you yet"** and offers **"Search near you"**: a Google Maps search for the activity near her area. *(Claude's call; trade-off: Google shows ads on that search. The alternative is no link at all.)*

### 4. What the card shows

```
Reformer Pilates                                50 min
Places near you                                  ⓘ
  Studio A · Dubai Marina · 1.2 km               ↗
  Studio B · JLT · 2.8 km                        ↗
  Studio C · JBR · 3.4 km                        ↗
```

- Each row: venue name, its area, its distance. Tap ↗ opens Google Maps: with a Google place ID, `https://www.google.com/maps/search/?api=1&query=<name>&query_place_id=<id>`; without one (Overture), `query=<name> <lat>,<lng>`.
- No price, no hours, no "open now", no rating.
- ⓘ opens **"How Bestie picks places"**: a short sheet, and the same text as a public page, saying only how places are picked: checked from the venue's own website; the nearest ones that fit your time and budget; nearest first. It says nothing about payment or ads for now (Khairul, 2026-12-22). The ad rules in 8 stay internal until ads exist; the page gains its ad wording then.
- The minutes shown are the activity's own; travel is a quiet extra line ("+ about 20 min travel") so her time adds up honestly.
- The "One of Ren's picks" wording and Ren-first ordering disappear from Member cards.

### 5. Price freshness

- New `place_activities.price_checked_at`: set whenever the venue's own site confirms a price for that activity, changed or not (in the refresh path, `sweep_refresh_place`). Backfill: the latest of the row's price write and its run.
- A price older than 60 days makes that venue ineligible (1. above), so it silently drops off cards until the refresh re-checks it. The refresh already visits approved places; it must refresh before 60 days elapse.
- Every price keeps its evidence URL (already stored).
- **Admin warning (Claude's call):** a small "Prices going stale" list in Admin's Catalogue: approved venue activities whose price is over 45 days old, so Ren sees a shortlist about to empty before it does.

### 6. Proof: "Where did you go?"

**Her tick is the Proof** (Khairul, 2026-12-22). Nothing about Proof changes: no photo check, no extra evidence. Members gain nothing by faking, and venues don't need strong evidence; Members must not be burdened to give brands more data.

Only when she ticks a place activity as done, the same moment shows one optional, one-tap row: **"Where did you go?"** with the venues she was shown plus "Somewhere else". Skipping it costs nothing, it never blocks the tick, it is never asked again or reminded, and it earns nothing. The answer is stored on the completion. It is a soft signal of whether the shortlist sends women to venues, read only in aggregate.

### 7. Logging (from day one)

- On each Suggestion: `places_shown` (ordered), anchor cost, activity minutes, travel minutes, and `place_scope`: `nearby` or `none`.
- **Taps are the main signal** (Khairul, 2026-12-22): a tap on a venue is read as her intent to go there. Taps on a venue row and on "Search near you": recorded server-side (one small endpoint), not only in consent-gated analytics, as `(suggestion_id, place_id or null, tapped_at)`.
- An Admin read-only **demand view**: per activity and area, per week, suggestions shown, venue taps, "Where did you go?" answers. Any cell with fewer than 5 distinct Members shows "fewer than 5". Never exported per Member.

### 8. The rules for future ads (written now, built later)

Recorded as an ADR in `docs/adr/` (internal; added to the public page only when ads launch):
1. Bestie chooses the activity first. Money is never consulted to choose an activity.
2. A paid venue can only appear for an activity already chosen, and only if it passes the same eligibility rule as everyone else (1.).
3. At most **one** ad line per Day plan, in its own bordered block, labelled **"Ad · إعلان"**, below the neutral shortlist, never inside it and never reordering it.
4. Each Member sees the same advertiser at most twice a week. At most 3 advertisers per activity and area, rotated evenly. No exclusivity.
5. Every venue shown carries a placement type: `nearby` now; `ad` later.
6. No health-authority-regulated services in ads.
7. Whoever approves venues for the Catalogue does not sell ads to them.
8. Before the first ad: a Dubai lawyer confirms Oriri's media licence position (Federal Decree-Law 55/2023 Art. 12), and the partner contract covers trade licence, price accuracy, no medical services, takedown and indemnity.

### 9. Visitors (not signed in)

The visitor planner (`src/app/wellness/bestie/engine.ts`) keeps its own copy of the 53 typed-in venues and "One of Ren's picks". It stops naming venues: cards say the activity and "Join to see places near you". *(Claude's call: visitors have no area history and plans aren't recorded, so a shortlist there can't be logged or checked.)* The typed-in list `venues.ts` is then removed.

## What is left to the builder

- Exact column names and types, the store port name, SQL shapes.
- Whether the Proof question lives on the completion row or a small side table.
- The card's visual treatment within the current look (DEC-039/040), and the copy, checked with ux-copy and humanizer, then shown to Ren.
- The fingerprint tests: bump to `bestie-10`, keep the old hash with a comment where nothing changed, add a fingerprint over a places-seeded grid.

## Done when

- A real Member in Dubai Marina checks in and her reformer, yoga, massage or brunch card shows up to 3 approved venues, nearest first, "Not paid", no prices or hours, each opening its Maps page.
- Her plan total fits her budget using real prices, and her time with travel counted; Proof unlocks on the activity's own minutes.
- The plan's Suggestions in the database carry the shortlist and snapshot; a tap is recorded; "Where did you go?" saves.
- No Member or visitor card shows a venue from the typed-in list or the words "Ren's picks".
- The ADR (internal) and the public "How Bestie picks places" page (no ad wording) exist.

## Release order

Apply and deploy in this order, never the reverse:

1. Apply the migration `20261222000100_bestie_venue_shortlist.sql` on the hosted database first.
2. Then deploy the edge functions `server` and `admin`. The new `server` reads the new columns, so deploying it before the migration would 500 every check-in.
3. Then ship the web bundle.

The old `server` is safe on the new schema (it ignores the new columns). If the web bundle goes out before the new `server`, Members see generic places only (no named venues), which is safe.
