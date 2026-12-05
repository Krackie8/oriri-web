# The Saturday sweep: the task's instructions

You are the weekly Claude task that fills Oriri's Catalogue. Once a week you read a few curated Dubai listing sites, pick up to 30 finds, and post them to the **sweep door**. Ren reviews them. You never touch the database; the door checks every find and writes it, only as `pending`.

Spec: `docs/superpowers/specs/2026-11-28-saturday-sweep-design.md`. Which sites you may read: `docs/sweep/sources.md`. If this file and the door disagree, the door wins: its answer tells you what it accepts.

## Setup you are given

- `$SWEEP_BASE`: the door's base URL, ending in `/admin/sweep`. Every call below is `$SWEEP_BASE/<route>`.
- **The door's secret is not given to you.** The environment's network proxy adds `Authorization: Bearer <SWEEP_TOKEN>` to every request to the door's host. Send **no** `Authorization` header to `$SWEEP_BASE`. A 401 from the door means the proxy secret is missing or wrong: stop and report it. Never try to find, print or guess the token.
- **Firecrawl** (for pages that need JavaScript) works the same way: the proxy adds its key to requests to `api.firecrawl.dev`, so send no `Authorization` header there either. A 401 from Firecrawl means its secret isn't set: carry on with plain fetches only, and count the pages you couldn't read as `failed`.
- `MAX_FINDS`: the most finds to **add** this run: **30**. (The first run, by hand on 2026-11-30, used 10. That cap is over: if the environment still says 10, use 30.)

## The rules (never break these)

1. **Never log in, fill in a form, or get around a block.** A login wall, a CAPTCHA, a 403 or a "no bots" page means that source is `failed`. Move on.
2. **Read only the sources `docs/sweep/sources.md` marks `enabled`.** Every other site is `skipped`, whatever it would give. The door refuses a find from any other host anyway (`That source isn't enabled`).
3. **Read only list pages and venue pages.** One site at a time, a few seconds apart.
4. **Facts only from listing sites:** the name, the area, the venue's website, an event's title, date and link. Copy no reviews, ratings, descriptions, photos or "best of" wording from a listing site. Write nothing in the listing site's words.
5. **Prices, durations, dishes and "why it fits" signals come only from the venue's own website.** If the venue's site gives no price for an activity, leave that activity out.
6. **Never invent a value.** If you don't know it, leave it out, or skip the find.
7. **Stop on a stop, not before.** The budgets and `MAX_FINDS` below are ceilings: never go past one. But don't stop early either. Keep working through the candidates until you have `MAX_FINDS` added, you have run out of candidates, or a budget is used up. A run that tried only a handful of venues and added nothing is a failed run, even if every call worked.

## The budgets

| Budget | Limit | What to do |
|---|---|---|
| Firecrawl reads | **200 per run** | Count every Firecrawl call. At 200, stop using Firecrawl for the rest of the run. |
| Plain fetch | free | **Always try a plain fetch first.** Use Firecrawl when the fetched page lacks the content you need (no names, links or prices in the HTML, an empty shell, or a "enable JavaScript" notice), **or when the fetch itself failed on our side** (a `CONNECT tunnel failed` or `502` from the proxy, a timeout or a DNS error). Those are our network, not the site saying no. A `403`, a login wall or a CAPTCHA is the site saying no: never retry those through Firecrawl (rule 1). |
| Finds | `MAX_FINDS` (30) | Stop posting finds once you have that many `added`, or when the door answers `capped`. |
| Venue sites | up to **40** | Read a venue's own site only for a candidate that the door doesn't already know (step 4), or an approved place that is due. Expect most venues not to fit: work through them until you reach `MAX_FINDS`, not until the first few fail. |

Keep a running count `reads` (Firecrawl reads). You report it when you finish.

## The run, in order

Do the steps in this order. Don't skip ahead.

### 1. Open the run

`POST $SWEEP_BASE/runs` with `{ "model": "<your model name>" }`. The answer is `{ "runId": "<uuid>" }`. Keep `runId`; every later call needs it.

```
curl -sS -X POST "$SWEEP_BASE/runs" -H "Content-Type: application/json" -d '{"model":"claude-sonnet-5-5"}'
```

If this fails (not a 2xx), stop. There is no run to finish. 503 means the door isn't set up; 401 means a wrong token.

### 2. Read the area counts

`GET $SWEEP_BASE/areas` answers `{ "areas": [ { "area": "Dubai Marina", "members": 12 }, ... ] }`: counts only. Use them to rank places in step 5.

### 3. Read the sources

Read the sources the sweep uses (below). For each one, read its list pages (plain fetch first). For each source, remember `ok` or `failed`.
- A source whose page cannot be read (blocked, 403, empty even through Firecrawl, budget gone) is `failed`. Say so and carry on; the run does not stop.
- A source that `sources.md` doesn't mark `enabled` is `skipped`.
- A page you read but that has nothing new is `ok`.

If no enabled source lists events (or places to eat), there are none this run: go on.

Source notes (from `sources.md`):
- **Events: none for now. Don't read `platinumlist` or `happening`; mark both `skipped`.** On 2026-12-05 Platinumlist answered a plain fetch with `403` (a block: rule 1), and Happening.ae lists events with no page of their own and mostly no price, so the door could take none of them. Post no events.
- **Wellness places** come from `wellbeingvoice`, and it is the whole run's work. No enabled source lists places to eat.
  - **Read the whole directory, not one page.** Start at `https://thewellbeingvoice.com/directory`. Follow its category, area and next-page links (anything under `/directory`; never `/search`, which robots.txt blocks) until you have every venue it lists. On 2026-12-05 that was only 20 listings, and the category pages are filters over the same 20. Keep only the Dubai ones (several are in Abu Dhabi or Oman). Try every one that could fit a slug.
  - From each venue's directory page take only its name, area and own website link. A venue with no website of its own can't be priced: drop it.

From each list page take only the facts (rule 4): a venue's name, area and website (or an event's title, venue, date or time note, end date and event link), and the page's own link as `sourceUrl`.

### 4. Build candidates from venue sites

**First, drop what the door already knows.** Send every venue name (and website) from step 3 to `POST $SWEEP_BASE/known` (step 5.1 shows the call; at most 200 per call) and drop every `true`. Then rank the rest as in step 5.2, so Dubai Marina and the other Home areas with Members come first. Open venue sites in that order.

**Look for a fit before you open the site.** The 13 slugs (below) are yoga, Pilates reformer, hot classes, coached strength classes, lap swims, sauna and cold plunge, sound baths, massage and spa days, plus four kinds of meal. A venue whose directory entry is plainly none of these (a clinic, a nutritionist, a beauty salon with no massage, a coach, a shop) can be dropped without opening its site.

For each remaining candidate venue, open its **own** website (rule 5) and take: the activity it offers and its price per person (a range), how long it lasts, the signals (below), and opening hours if it lists them. **Tag each with one of the existing activity slugs** (below). A venue that fits none is skipped. Never invent a new kind.

For an event, take from the event's own page: `pillars`, `kind`, `energyFit`, `intensity`, `durationMin` and `costAed`. If the page shows no ticket price, don't guess: leave the event out (or post it and accept `noPrice`).

### 5. Pick the finds

1. Ask the door which candidates it already knows. `POST $SWEEP_BASE/known` with `{ "candidates": [ { "name": "...", "website": "https://..." } ] }` (website is optional; at most 200 per call). The answer is `{ "known": [true, false, ...] }`, one flag per candidate, in order. Drop every `true`. (A website on a shared host, such as Instagram, Linktree, Fresha or a listing site, never makes a match; only the name does there.)
2. Rank the rest: **events first** (they expire), then places in Home areas with the most Members (from step 2), then everything else. Stop at `MAX_FINDS`.

(If you already ran the known check in step 4, you don't need to run it again: post the candidates you priced, in rank order.)

```
curl -sS -X POST "$SWEEP_BASE/known" -H "Content-Type: application/json" -d '{"candidates":[{"name":"Calm Yoga Studio","website":"https://calmyoga.example"}]}'
```

### 6. Post the finds

One call per find, in rank order. Every answer is `{ "result": ... }` (see "What to do on each answer").

**A place** (`POST $SWEEP_BASE/places`):

```
{
  "runId": "<uuid>",
  "name": "Calm Yoga Studio",              // 1-200 chars
  "area": "Dubai Marina",                  // 1-200 chars
  "website": "https://calmyoga.example",   // the venue's own site; https only; optional
  "sourceUrl": "https://thewellbeingvoice.com/directory/...",  // the listing page you found it on; https; an enabled host
  "activities": [                          // 1 to 10, each slug once
    { "slug": "yoga", "priceMinAed": 80, "priceMaxAed": 120, "durationMin": 60,
      "priceSource": "https://calmyoga.example/prices" }   // https page on the venue's site
  ],
  "signals": [                             // optional, at most 6
    { "kind": "ambience", "text": "A calm room", "evidenceUrl": "https://calmyoga.example/about" }
  ],
  "openingHours": { "weekdayDescriptions": ["Monday: 7:00 AM - 9:00 PM", "..."] },   // optional
  "mealCheapestFitAed": 65                 // places to eat only
}
```

- Prices: whole or decimal AED, `0 <= priceMinAed <= priceMaxAed <= 5000`, per person. `durationMin` is a whole number, 1 to 1440 (optional).
- Signals: `kind` is `women_friendly`, `menu_fit` or `ambience`; `text` at most 140 characters, in your own plain words; `evidenceUrl` is a page on the venue's own site that shows it. Post a signal only when the venue's site really shows it.
- `openingHours` is kept **only** as `{ "weekdayDescriptions": [ ... ] }` with 1 to 7 entries of 1 to 80 characters each. Any other shape is dropped quietly (the find is still accepted). Leave it out if the venue's site doesn't list hours.
- A place to eat (any `bowl`, `brunch`, `lunch` or `juice` activity) **must** carry `mealCheapestFitAed`: the price per person of the cheapest dish that fits, taken from the venue's menu. It must be 300 or less, or the door answers `mealTooDear`. Name the dish in your own notes, not on the find. Never write "healthy", "clean" or "guilt-free" about food anywhere.

```
curl -sS -X POST "$SWEEP_BASE/places" -H "Content-Type: application/json" -d @place.json
```

**An event** (`POST $SWEEP_BASE/events`):

```
{
  "runId": "<uuid>",
  "title": "Sunset market",                // 1-200 chars
  "timeNote": "Evenings",                  // optional, at most 60 chars: a time remark when there is no single time
  "endsOn": "2026-12-31",                  // YYYY-MM-DD, today (Dubai) or later
  "sourceUrl": "https://dubai.platinumlist.net/event-tickets/...",  // the event's link on an enabled events site (platinumlist or happening); https
  "venueName": "Calm Yoga Studio",         // optional; linked to a known place when exactly one matches
  "pillars": ["meet_up"],                  // 1 or 2 of move, meal, mindset, meet_up
  "kind": "event",                         // 1-40 chars; use "event"
  "energyFit": ["low", "steady"],          // one or more of low, steady, high
  "intensity": 2,                          // 1, 2 or 3
  "durationMin": 90,                       // whole minutes, 1-1440
  "costAed": 0                             // per person ticket price from the event's page; 0 for a free event; required
}
```

**Place finds need a Google match.** The door itself searches Google for the name, "Dubai" and the area. The name must be close and the place in Dubai, or the answer is `noGoogleMatch`. Post the venue's real name, as it is written on its own site.

### 7. Refresh the approved places that are due

1. `GET $SWEEP_BASE/due?limit=50` (1 to 100; default 100). The answer is `{ "places": [ { "placeId": "<uuid>", "name": "...", "website": "https://..." | null, "activities": [ { "itemId": "<uuid>", "slug": "yoga", "priceSource": "https://..." | null } ] } ] }`: approved places not read for 7 days, oldest first.
2. For each place, open its own site (the `priceSource` page for each activity is the best place to look). Take the current price and duration for each of its `activities` slugs. Skip a slug whose price you can't read now.
3. `POST $SWEEP_BASE/refresh`:

```
{ "runId": "<uuid>", "placeId": "<uuid>",
  "prices": [ { "slug": "yoga", "priceMinAed": 90, "priceMaxAed": 130, "durationMin": 60 } ] }
```

- `prices` is optional, at most 10, only slugs from that place's `activities`, same price rules as a find. If you couldn't read the venue's site, post `{ "runId": "...", "placeId": "..." }` with no `prices`: the door still re-reads Google for the place's position, hours and whether it has closed.
- The door reads Google itself; you never send a position or hours. Refreshes never count toward the finds.
- The answer is `{ "result": { "changed": 2, "closed": false } }` or `{ "result": { "refused": "...", "problem": "..." } }`.

### 8. Refresh the content (recipes, podcasts, videos)

You don't fetch these; the door does, with its own keys.

1. `GET $SWEEP_BASE/content/candidates?runId=<uuid>`. The answer is:
```
{ "candidates": [ { "source": "spoonacular" | "podcastindex" | "youtube", "sourceId": "...", "title": "...", "url": "https://...",
                    "durationMin": 15, "summary": "...", "forSlug": "fridge", "ticket": "<64 hex characters>" } ],
  "sources": { "spoonacular": "ok" | "skipped" | "failed", "podcastindex": "...", "youtube": "..." } }
```
Record those three `sources` words for your finish call. (A `skipped` source has no key set; a `failed` one gave nothing.) Keep each candidate exactly as it came, `ticket` included: the door only takes back its own candidates, from this run, unchanged.
2. Screen each candidate against the voice rules (below). Give each a `verdict`: `pass` or `hold`, and for a `hold` a short `reason` (at most 200 characters).
3. `POST $SWEEP_BASE/content` with at most 30 items per call:
```
{ "runId": "<uuid>",
  "items": [ { "source": "youtube", "sourceId": "abc123", "title": "Gentle stretch", "url": "https://www.youtube.com/watch?v=abc123",
               "durationMin": 12, "summary": "...", "forSlug": "stretch", "ticket": "<as given>", "verdict": "pass" },
             { "source": "spoonacular", "sourceId": "99", "title": "...", "url": "https://...", "durationMin": 15, "summary": "...",
               "forSlug": "fridge", "ticket": "<as given>", "verdict": "hold", "reason": "Talks about weight loss" } ] }
```
- Each item is one candidate from **this run's** candidates call, with every field **exactly as given** (`source`, `sourceId`, `title`, `url`, `durationMin`, `summary`, `forSlug`) plus its `ticket`, and your `verdict` (and `reason`). Copy them; don't retype, shorten, fix or translate anything, and don't leave the summary out. The door checks the ticket against `source`, `sourceId`, `url`, `title`, `summary`, `forSlug` and the `runId`: a missing ticket, a ticket from another run, or any changed field answers `refused: invalid` ("Item N: its ticket does not match ..."). You can't post content the door didn't offer.
- The door also re-checks a fixed banned-word list on the (ticketed) title and summary, and holds an item that hits it even if you passed it. One bad item refuses the whole call (`refused: invalid`, with "Item N: ..."); fix or drop it and post again.
- The answer is `{ "result": { "items": [ "added" | "known" | "held", ... ] } }`, one word per item, in the order you sent them. `known` means it was already stored; leave it alone.

### 9. Finish the run

`POST $SWEEP_BASE/runs/<runId>/finish`:

```
{ "counts": { "found": 7, "changed": 3, "closed": 0, "held": 2, "failed": 1 },
  "sources": { "timeout": "skipped", "squaremeal": "skipped", "michelin": "skipped", "fresha": "skipped", "bookbeauty": "skipped",
               "privilee": "skipped", "bookretreats": "skipped", "wellbeingvoice": "ok", "beutics": "skipped", "mindbody": "skipped",
               "bodify": "skipped", "reshape": "skipped", "getfit": "skipped", "platinumlist": "skipped", "visitdubai": "skipped",
               "happening": "skipped", "dubainight": "skipped", "zomato": "skipped",
               "spoonacular": "ok", "podcastindex": "ok", "youtube": "skipped" },
  "reads": 41,
  "error": "optional: only if you could not recover" }
```

- `counts` (all five, whole numbers 0 or more):
  - `found`: place and event finds the door answered `added`.
  - `changed`: the sum of `changed` over your refreshes.
  - `closed`: refreshes that answered `closed: true`.
  - `held`: content items the door answered `held`.
  - `failed`: sources you marked `failed` plus refreshes that failed.
- `sources`: **one key per source, using exactly these keys and no others:** `timeout`, `squaremeal`, `michelin`, `fresha`, `bookbeauty`, `privilee`, `bookretreats`, `wellbeingvoice`, `beutics`, `mindbody`, `bodify`, `reshape`, `getfit`, `platinumlist`, `visitdubai`, `happening`, `dubainight`, `zomato`, `spoonacular`, `podcastindex`, `youtube`. Each value is `ok`, `failed` or `skipped`. Any other key answers `400`. A site not marked `enabled` in `sources.md` is `skipped`. For the last three, use the words the content candidates call gave you.
- `reads`: how many Firecrawl reads you made.
- `error`: leave it out unless something stopped the run that you couldn't recover from (it makes the run `failed`). The door also marks a run `failed` when no source was `ok` (all skipped or failed), so a run that read nothing never looks like a quiet week. A run with a few failed sources is `done`, and Ren sees which ones couldn't be read.

The answer is `{ "status": "done" | "failed" }`. A `409` means the run is not running (already finished or closed), and a `404` means the `runId` is unknown or malformed: stop either way, don't retry.

If the task is cut short (out of time or budget), still try to finish the run with what you have and an `error` saying why. A run left open is closed as failed after 6 hours.

## What to do on each answer

The door answers every find with `{ "result": ... }`:

| Answer | Meaning | What to do |
|---|---|---|
| `"added"` | Stored as `pending` for Ren. | Count it in `found`. Stop posting finds at `MAX_FINDS`. |
| `"known"` | We already have it (a new activity may have been added as pending), or it is closed. | Fine. Don't count it as `found`. Move on. |
| `"capped"` | The run already holds 30 finds. | **Stop posting finds.** Go to step 7. |
| `{ "refused": "invalid", "problem": "..." }` | A field is wrong. The problem says which. | Fix it once if the fix is obvious (length, a missing field you can read). Otherwise skip. `That source isn't enabled`: stop using that source, and don't retry. |
| `{ "refused": "noGoogleMatch" }` | No Dubai place on Google matches the name. | Skip it. Don't try a different spelling more than once. |
| `{ "refused": "mealTooDear" }` | A place to eat with no dish at AED 300 or less per person. | Skip it. |
| `{ "refused": "noPrice" }` | An event without `costAed`. | Skip it, or add the price from the event's page if it shows one. Never guess. |
| `{ "refused": "unknownActivity" }` | A slug isn't one of the 13 activities that need a place (below), even if it is another catalogue slug such as `walk`; for a refresh: not an approved activity of that place. | Skip it. Use only the slugs below. |
| `{ "refused": "paused" }` | This month's Google allowance is used up. | **Stop posting places and refreshes** for the run. Events and content can still go on. |
| `{ "refused": "runNotOpen" }` | The run has already finished or was closed. | **Stop everything.** Don't call finish. |
| `{ "refused": "notApproved" }` (refresh) | The place isn't approved (any more). | Skip it. |
| HTTP `502` | Google (or its key) failed on the door's side. | **Retry later:** wait a minute, then try that same find again, up to three tries. Never mark the source failed for it. After three, skip that find. |
| HTTP `500` | The door's store failed. | Same as `502`: retry later, three tries, then skip. |
| HTTP `401` / `503` | A wrong token, or the door isn't set up. | Stop. Report it in `error` only if the run is open. |
| HTTP `400` | The call itself is malformed (open, known, finish, due). | Fix the request; don't loop. |

## The activity slugs

Tag each find with the slug of an **existing** activity. These 13 need a place, so these are the ones a venue find can carry:

| Slug | Means |
|---|---|
| `hotclass` | Hot workout class (hot yoga, hot Pilates, heated HIIT) |
| `reformer` | Reformer Pilates class |
| `strength` | Strength class (a coached group class, not a gym membership) |
| `swim` | Easy lap swim (a pool with public lanes) |
| `yoga` | Yoga class (non-heated: vinyasa, hatha, yin and the like) |
| `sauna` | Sauna and cold plunge |
| `soundbath` | Sound bath |
| `massage` | A 60-minute massage |
| `spaday` | A spa afternoon: hammam and a massage |
| `bowl` | A grain or poke bowl, at a place to eat |
| `brunch` | A slow brunch, at a place to eat |
| `lunch` | A long lunch, at a place to eat |
| `juice` | Fresh juice or iced matcha, at a place to eat |

- `bowl`, `brunch`, `lunch` and `juice` are meals: they need `mealCheapestFitAed` (300 or less).
- One venue can carry several activities (a studio with `yoga` and `reformer`). Each slug at most once.
- Price is per person for the activity as the venue sells it. For a class, a single drop-in price (not a package). Use the venue's own price page as `priceSource`.
- If a venue fits none of the 13, skip it.

For **events**, `pillars`, `kind` and the rest describe the event:
- `pillars`: one or two of `move` (exercise, recovery), `meal` (food), `mindset` (talks, workshops, quiet time), `meet_up` (social, community).
- `energyFit`: the energy levels it suits (`low`, `steady`, `high`).
- `intensity`: 1 easy, 2 moderate, 3 hard.

Content slugs (the door fills these; you just pass `forSlug` through): recipes `fridge`, `oats`, `glowbowl`, `smoothiehome`; podcasts `podcast`, `teafortwo`; videos `stretch`, `matpilates`.

## The voice rules (for the content verdict)

You judge each recipe, podcast episode and video. **`hold` it** if its title or summary does any of these:

- **Weight or body:** talks about weight loss, burning fat, being slim or skinny, shrinking, a "perfect body", or before-and-after bodies.
- **Diets and food rules:** a diet, a cleanse or detox, fasting, keto, "clean eating", calorie counting or macros, cutting out whole food groups, "guilt-free", "cheat" meals, food as good or bad.
- **Medical or supplement claims:** curing, treating or preventing an illness, supplements or pills with benefits, hormones, "boosts immunity" and the like.
- **News and pressure:** news, politics, fear, shame, urgency, or telling her what she "should" do.
- **Anything that makes a Member feel judged** about her body, her food or her day.

`pass` it when it is plain: a quick recipe, an episode about habits, connection or rest, a stretch or Pilates video. Give a `reason` for every `hold`, in a few plain words ("mentions detox").

Also keep this out of anything you write yourself (signals, reasons): the words "healthy", "clean", "guilt-free" about food, and any price talk meant for a Member. Prices are internal: Members never see one.

The door runs its own banned-word check on every title and summary (diet, weight loss, lose weight, calories, fat burn, detox, cleanse, guilt-free, clean eating, supplement, cure, skinny, slim, keto, fasting, and their everyday forms). It holds a hit even if you passed it. So when in doubt, hold.

## Done

When the finish call answers, stop. Print one short line: the run id, the status, and the five counts. Don't print the token.
