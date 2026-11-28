# Catalogue review: Ren's screen (design)

**Date:** 2026-11-28 · **Status:** approved by Khairul, 2026-11-28 · **Part of:** #100 piece 4 (Admin Catalogue), step 2
**Builds on:** `2026-11-27-catalogue-review-design.md` (the data shape, now live as `15e58fc`) and `2026-11-22-admin-revamp-design.md` (Home of tiles). Where this document changes either, it says so.
**Mockups:** `.superpowers/brainstorm/84-1795871395/content/list-and-card.html` and `decide-flows.html` (not committed; the sketches below carry what they settled).

## Intent

Once a week Ren works through what the Saturday sweep found and decides on each find. **She does it mostly on her phone** (Khairul, 2026-11-28). The screen has to let her decide on each find from one card, without leaving Admin and without reading anything technical. Her judgement is about women-friendliness and how a place feels, so the card leads with photos, prices, location and what people say. It never shows a star rating.

## Goals

- **A list, then a card** (Khairul picked B over one-card-at-a-time, 2026-11-28). The list shows how much is waiting, grouped by kind. Each find opens a full card. After each decision the card moves straight on to the next find of the same group, then the next group.
- **The card from the 11-27 design:** photos, each activity with a per-person AED range, minutes and a link to where the price came from, a small map with the distance from the nearest Home area centre, "How it feels", and Approve, Edit then approve, and Reject.
- **Reject is one tap plus a reason chip.** A note is optional.
- **Undo straight after a decision** (Khairul picked A, 2026-11-28). A slipped thumb on a phone can be put right at once.
- **One place to see and undo a whole run** ("This week's run").
- **Held content** can be released or removed from the same list.

## Non-goals

- **Adding or fixing places by hand.** It's the secondary path. It gets its own design after this one. *(My call. The list does not show "+ Add a place" in this build; the mockup's button is dropped.)*
- **Managing places she has already approved** (editing them later, retiring them). That belongs with adding by hand.
- **Star ratings, review counts or Google's AI review summaries,** anywhere on the screen.
- **Storing photos or reviews.** They are fetched live per card (11-27 constraint, unchanged).
- **The Saturday sweep itself and the `bestie-5` engine.** Steps 3 and 4.

## Anti-goals (a failure even if it works)

- A count that changes for any reason other than a decision. "14 to review" is the true number waiting, whatever she has scrolled past. See the vault gotcha `a-count-beside-a-hide-control-must-stay-the-true-total`.
- A label that over-claims its source. A price says where it came from. A review is marked as Google's. A signal is marked as the venue's own site. A date says what it is the date of ("Found by Saturday's sweep, 29 Nov", not a bare date).
- An undo that silently loses a later change, or erases the record that a decision was made.
- Any technical word or id in what she reads.
- Words like "healthy", "clean" or "guilt-free" on a place to eat. The card shows the dish.
- A card that looks broken before the Google key exists. It must say plainly that photos and reviews are not connected yet.

## Constraints

- **Live is shared** (`lemtlurqzmjdahbhunhz` serves staging and production). Migrations are additive, with `lock_timeout`. Nothing is applied or deployed without Khairul's yes.
- **Everything goes through the `admin` edge function** (ADR-0002). The tables stay locked to `service_role`.
- **Google Places, live only.**
  - The Places API (New) returns **at most 5 reviews** per place, chosen by Google. "Reviews mentioning women, staff or atmosphere first" therefore orders those 5; it cannot search all of them. The card links to the full listing on Google for the rest. *(This narrows the 11-27 goal. It is a limit of the source, not a choice.)*
  - Reviews and photos must be shown with their attributions: the author's name, and Google's attribution, as Google's display rules require. The builder confirms the current wording before shipping.
  - Photo URLs from Google are short-lived. They are fetched when the card opens and never stored.
  - **Google must cost nothing for now** (Khairul, 2026-11-28: the platform stays at no cost until it has traction).
    - On Google's price list of 2026-11-28, a card costs about $0.048: one Place Details call at the Enterprise + Atmosphere rate ($25 per 1,000), 3 photos ($7 per 1,000 each) and one static map ($2 per 1,000).
    - Each month, Google allows 1,000 Place Details calls, 1,000 photos and 10,000 static maps for free.
    - **The `admin` function keeps a monthly count of each kind of call.** It stops before the free allowance runs out, at **900 Place Details calls, 900 photos and 9,000 maps** per calendar month (UTC). That leaves room for Khairul's own tests and for months that Google counts slightly differently.
    - A call is counted before it is made, whether or not Google answers, so the count can only run high, never low.
    - Once a cap is reached, the card says so (§7). The rest of the card, and every decision, still works.
    - At 15 to 30 finds a week (about 65 to 130 cards a month), the caps are never reached in a normal month. Photos would be the first limit, at about 300 cards.
    - **A card reuses what it fetched while Admin stays open.** Reopening a card in the same visit, or reopening it after Undo, makes no new call. Nothing is kept after the page closes.
    - **Backstop on Google's side (Khairul's step):** a per-day quota on each API in the Google Cloud console, plus a budget alert at $1. The app's cap is the guarantee; the quota catches a bug in it.
    - The free allowance is per billing account. If anything else on Khairul's account uses Places or Static Maps, the caps are lowered by that much.
- **The map** uses Google's Maps Static API on the same key, so the key needs that API enabled as well as Places. Without it the card shows the distance and an "Open in Google Maps" link, with no map image.
- **Phone first.** It works at 360px wide and on a laptop. The project's guidelines apply: text at least 14px, no italics, the wellness palette, and the pill and field styles already used in `EventsScreen.tsx`.

## Approaches

**How she moves through finds** (picked: B)

| | Approach | Trade-off |
|---|---|---|
| A | One card at a time: it opens on the first pending find, with next and previous. | Fast and focused on a phone, but she can't see the week as a whole or pick her order. |
| **B (chosen)** | A list grouped by kind, opening a full card. After a decision it moves on to the next find. | One extra tap per find. It matches how Events works, and the list is somewhere to come back to after a break. |

**Taking a decision back** (picked: A)

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | Undo straight after a decision. A new route puts the find back to waiting, and writes an "undone" row to the log. | One more route and one more log value. The log keeps both the decision and its undoing. |
| B | No undo. A mistake is fixed later from the place itself. | Needs a "manage approved places" screen that isn't designed yet. |

**Where photos and reviews come from** (my call)

The `admin` function calls Google and hands the card what it needs. The key never reaches the browser, and Admin already goes through `admin` for everything. Calling Google from the browser would put the key in the page, and a separate function would be a second thing to deploy and secure.

## The design

### 1. The list

```
← Home            CATALOGUE
14 to review
Found by Saturday's sweep, 29 Nov

NEW PLACES · 6
[photo] Core Reform Studio               (New)
        JLT · Reformer, Mat Pilates · 2.1 km
[photo] Greens & Grains                  (New)
        Marina · Bowl, Brunch · 0.8 km
...
NEW ACTIVITIES AT YOUR PLACES · 3
NEW EVENTS · 4
HELD CONTENT · 1

[ This week's run ]
```

- **Groups, in this order:** New places, New activities at your places, New events, Held content. A group with nothing waiting is not shown.
- **"N to review"** counts every waiting find in every group: places, activities at approved places, events and held content. It is the same number the Catalogue tile on Home shows ("14 to review", with the blush pill).
- **The date line names the run** that found the oldest waiting find. If finds from more than one run are waiting, it reads "Found by the last 2 sweeps". If only held content is waiting, the line is left out.
- **List rows show stored data only:** name, area, the activities' names, and the distance. **The list never calls Google.** A thumbnail is a plain tile with the find's kind ("Place", "Event", "Video"). Photos appear only on the card. *(My call, after the builder check. A photo needs a paid Place Details call first, so live list thumbnails would cost about a full card per row on every list load. This changes the first mockup, which showed photo thumbnails.)*
- **The area label** is the short name of the nearest Home area centre ("JLT"), worked out from the stored position, not from the free-text `places.area`. The short names are added beside the centres in `areas.ts`. A place with no stored position shows its stored `area` text. *(My call.)*
- **Order within a group:** oldest find first, so nothing sits at the bottom for weeks.

### 2. The card (a new place)

```
← 14 to review          1 of 6 places
[ photo ][ photo ][ photo ]       live, from Google
Core Reform Studio
JLT · Open today 7:00–21:00 · Google listing

Activities. Untick any you don't trust.
[✓] Reformer Pilates
    AED 150–180 per person · 50 min · price from their site
[✓] Mat Pilates
    AED 80–95 per person · 45 min · price from their site

[ small map ]
2.1 km from the JLT centre

How it feels
· Ladies-only classes on weekday mornings   their site
Reviews from Google, newest that mention women, staff or atmosphere first
"Felt really comfortable as a woman training alone…"  Sara M. · 4 weeks ago
"Calm, bright studio…"                                 Aisha K. · 2 months ago
See all reviews on Google

[ Reject ] [ Edit ] [ Approve 2 ]
```

- **"1 of 6 places"** counts within the group she is in.
- **Hours:** "Open today …" from `opening_hours`, in Dubai time. Tapping it shows the week. With no hours stored: "Hours not found".
- **Each activity** shows its price range and minutes. "price from their site" links to the activity's price source. Without one it reads "price source not recorded". It never shows a blank.
- **Distance:** from the nearest Home area centre, using the centres in `supabase/functions/server/areas.ts`. The words name the centre ("from the JLT centre"). A place with no stored position shows "Position not found" and can't be approved (the live check `places_approved_has_coords` already refuses it). The card says why.
- **"How it feels"** shows the venue's own signals first, each with its link, then up to 5 reviews from Google. Reviews whose text mentions women, ladies, female, comfortable, safe, staff, instructor, atmosphere, calm or vibe come first, newest first. Then come the rest, newest first. *(My call on the word list. It lives in one constant and is tunable.)* No star or rating number is shown next to a review.
- **The bottom bar** stays fixed while she scrolls. "Approve N" counts the ticked activities. With none ticked, the button reads Reject and opens the reasons (11-27 §8).
- **The other cards use the same layout:**
  - **A new activity at a place she has approved:** the place's photos, name and map, with only that one activity. The buttons are Reject, Edit and Approve.
  - **A new event:** its title, its time note and "until" the end date (`ends_on`), its place (when it has one), and "where we found it" linking to `source_url`. When the event has a place, the card shows that place's live photos and map. Otherwise there's no photo strip. No column is added for an event image or start date. *(My call: `catalogue_items` has neither, and the time note already carries when it happens.)* The buttons are Reject, Edit and Approve. Edit covers the title, the time note and the end date.
  - **Held content:** its title, kind and source link, and why the automatic check held it. The buttons are Remove and Release, with no reason chips.

### 3. Reject

A sheet rises over the card with the question "Why not this one?" and eight chips, one of which must be picked:

| Chip | Stored reason |
|---|---|
| Not women-friendly | `not_women_friendly` |
| Doesn't feel right | `doesnt_feel_right` |
| Too far | `too_far` |
| Wrong price | `wrong_price` |
| Closed | `closed` |
| Already listed | `duplicate` |
| Not a fit | `not_a_fit` |
| Other | `other` |

Below the chips are "Add a note (optional)" (up to 280 characters), then Cancel and Reject. Reject stays disabled until a chip is picked. `bad_run` is never offered.

### 4. Edit, then approve

A full-screen form with only what the live route accepts:
- the name and the area (free text, as the live route accepts, with the Home areas offered as suggestions; the stored value is shown as it is);
- for each ticked activity, the AED per person from and to, and the minutes;
- the text of each venue signal.

The one button reads "Approve N with changes". If nothing was changed it sends a plain approve. Errors come back in the route's own words ("Check the prices: the lowest can't be above the highest.") and show under the field they belong to.

### 5. After a decision, and Undo

- **The card moves on** to the next waiting find. A dark message across the top confirms what she did ("Core Reform Studio approved, 2 activities" or "… rejected: Doesn't feel right") and offers **Undo**. The message stays for 8 seconds. *(My call on the length.)* The list's count drops by one.
- **Undo puts the find back exactly as it was before the decision:** waiting, with its old values, and for content, held. The list's count goes back up. The card she undid opens again.
- **Undo is refused, in plain words, when** something has happened to the find since: another decision on it, or a sweep update to a field the decision touched. The message then reads "That's changed since, so it can't be undone here."
- When the message has gone, the decision stands. There's no undo from the list (see Non-goals).
- **The server enforces this too.** A decision can be undone only by the admin who made it, and only within 2 minutes of it. Otherwise the route answers "That can't be undone any more." The 2 minutes allows for a slow phone connection behind the 8-second message. Without the limit, the route would be a back door into "manage approved places". *(My call, after the builder check.)*

### 6. This week's run

From the button at the foot of the list:

```
← Catalogue          SATURDAY 29 NOV
Finished 06:42
New finds            14
Your places updated   9
Marked closed         1
Content held          1
Couldn't read         2

Something look wrong with this run?
Undoing it rejects the finds still waiting and puts back
the updates it made. What you've already approved stays.
[ Undo this run ]
```

- **Where the numbers come from:**
  - The five lines are the run's stored `counts`. This build fixes their shape as `{ found, changed, closed, held, failed }`, whole numbers. The sweep (step 3) must write exactly that.
  - A missing or malformed key shows "not recorded" on its line, never 0.
  - The confirm line's figures are worked out live at the moment she taps: finds from that run still waiting, and that run's `catalogue_changes` rows. They are not taken from `counts`. *(My calls, after the builder check.)*
- It shows the latest run. A failed run shows "This run stopped before it finished", with no numbers it can't stand behind. A run that is still going shows "Still running".
- **Undo this run** asks once ("Undo Saturday's run? 11 waiting finds will be rejected and 9 updates put back.") and then calls the live undo route. The result is told in her words, including any field it left because it changed since ("2 updates were left because they've changed since").
- An undone run shows "You undid this run on 30 Nov", and the button is gone.
- *(My call: only the latest run is shown. Older runs can come later if she asks.)*

### 7. States the screen must handle

- **Nothing waiting:** "Nothing to review. The next sweep runs on Saturday."
- **Google not connected** (no key set): the photo strip reads "Photos and reviews show here once Google is connected", with a link to the listing when one exists. The map falls back to the "Open in Google Maps" link.
- **Google didn't answer** (an error or a timeout): "Photos and reviews didn't load. Try again." The rest of the card still works, and she can still decide.
- **The month's free allowance is used up:** "Photos and reviews are paused until 1 Dec, to keep Google free." The month shown is the next one. The listing link still shows. When only the map cap is reached, the map falls back to the "Open in Google Maps" link. When only the photo cap is reached, the photo strip carries this line and the reviews still show.
- **A find decided elsewhere** (in another tab, or by Khairul): the route answers "That's no longer here." The card moves on and the list refreshes.
- **An expired sign-in:** as on the other Admin screens.

### 8. Home tile

The Catalogue tile turns on. Its line reads "N to review", with the blush pill when N > 0, and "Nothing to review" otherwise. It uses the same count as the list.

### 9. What the `admin` function needs (my calls on the shapes)

New read routes:
- `GET /admin/catalogue/review`: the groups with their rows, the total, and the date line's run or runs. Stored data only.
- `GET /admin/catalogue/places/:placeId`: one card's stored data: hours, activities with their price sources, signals, position and the nearest area centre with its distance.
- `GET /admin/catalogue/places/:placeId/live`: photos (short-lived URLs plus attributions) and up to 5 reviews (text, author, relative time, and whether each mentions the words above), ordered as in §2. It answers `notConnected` when no key is set, `unavailable` when Google fails, and `paused` (with the date it resumes) when the Place Details cap is reached. Nothing from it is stored or logged beyond the request line.
- `GET /admin/catalogue/runs/latest`: the latest run's status, times and counts, plus the live figures for the undo confirm line.

New write route:
- `POST /admin/catalogue/decisions/:reviewId/undo`: takes back one decision (§5).

**The monthly count** lives in a new table `bestie.google_usage (month date, kind text, calls integer, primary key (month, kind))`, where `kind` is `details`, `photo` or `map`. It is locked to `service_role` like the other tables. One SQL function reserves calls atomically: it adds `n` to the count only if the result stays at or under the cap, and says whether it did. It stores counts only, never anything from Google.

**Taking a decision back needs one additive migration:**
- `catalogue_reviews.decision` gains the value `undone`, plus a new nullable column `undoes bigint` pointing at the row it takes back. A check makes `undoes` required when the decision is `undone`, and forbidden otherwise. The log stays append-only: undo adds rows and never changes one.
- `catalogue_reviews` gains `decision_group uuid`, so that one tap that wrote a place row plus a row per activity can be taken back as one. The live decide functions set it (one value per call). Rows written before the migration have none and can't be undone, which is fine because no real decisions exist yet.
- Undo runs in one transaction. It checks that every row in the group is still the latest decision on its target, and that the target's fields still hold the decision's new values (from `edits`). It then writes one `undone` row per row in the group, and puts back each target's status and old values.

## Left to the builder

- Component split, state handling and the client types, following `EventsScreen.tsx` and `functionClient/admin`.
- The exact JSON of the new routes, and the Places API field masks. Ask only for the fields the card shows, to keep the call in the cheapest tier that has photos and reviews.
- Photo sizes. Ask Google for phone-width images, and smaller ones for list thumbnails.
- How the Google key reaches the function: a function secret, never in the repo or the browser.
- Postgres-twin tests for the migration and undo: append-only still holds, a group undoes all or nothing, and a stale undo is refused. Also Vitest tests for the route handlers' words, and a phone-width check of the screen.
- Confirming Google's current display and attribution rules, and the per-card price, before release.

## Related decisions

- 11-27: the data shape, approach C, and the decision and undo-run routes (`2026-11-27-catalogue-review-design.md`, DEC-023).
- 11-28 (this document): list then card; phone first; Undo straight after a decision; Google's 5-review limit accepted as a limit of the source.
