# Five Member fixes: repeats, Journal, Today's plan, podcast, "free" (design and plan)

**Date:** 2026-12-12. **Asked by and approved by:** Khairul.

## Why

1. Bestie suggests what a Member has just done. Only yesterday's picks are blocked, and completing
   something raises its rank, so it comes straight back (22 of 31 Completions on live returned within 7 days).
2. The Journal lists every Completion under the Day plan, which makes the page long.
3. "Today's plan" sits near the bottom of the Profile, so Members miss it.
4. The podcast page fails. Spotify returns `null` for an episode it can't show, and the server reads `.id` of it.
5. The home page says "free" about ten times, which makes Oriri feel cheap.

## Design

- **Rest.** A Completion rests its item for 7 days. An item shown but not done rests for 3. Light items rest too.
  A rested item always ranks above a resting one. When only resting items fit a Pillar, the one seen longest ago comes
  first. Two hard blocks stay: anything completed today, and yesterday's fuller picks. Swap choices
  follow the same rule. A plan is still never empty. After the rest, what she liked still counts. `bestie-7`.
  The rest is not learning: it needs no personalisation Consent, like the one-day block it replaces.
- **Journal.** Closed by default: how many done in 30 days and this week, and the latest. "View all" opens
  the 30 days. "Show earlier" adds older entries, 30 at a time, when there are any.
- **Profile.** One full-width main button under her Status: "Today's plan" when she has one, "Plan my day" when not.
  The old button at the bottom goes.
- **Podcast.** Skip episodes Spotify can't show. Keep the last good list and serve it when Spotify fails.
- **Home copy.** Buttons say "Plan my day". One line under the hero button: "Free for early Members. No app, no card."
  The closing heading is "Ready when you are". The Join card says "Free for early Members" too.
  No end date and no "limited time": there is no paid plan or price yet.

## Not in scope

New activities in the Catalogue (there are 34, so short, zero-budget days can still repeat), and the Legacy app.

## Approaches considered

- **Rest, with the longest-ago pick as the fallback (chosen).** Works with a small Catalogue.
- **A hard 7-day block.** Rejected: short, free days would run out of picks and lose Pillars.
- **Only dropping the points for a Completion.** Rejected: the same item could still win on goal and budget.

## Tasks (test first, one commit each)

1. `spotifyEpisodes.ts`: `toEpisodes(items)` and `withLastGood(fetch, cache)`; used by the episodes route and the orchestrator.
2. `bestie.ts`: `restOf(history, today)`, ranking, swap choices, `bestie-7` and its fingerprint.
3. `bestie.ts`, the journal route and the client: `before` and `earlier`. `journalView.ts`: `journalSummary(entries, now)`.
   `DayScreen.tsx`: the closed Journal.
4. `MemberProfilePage.tsx`: the button. `profile/planLink.ts`: `planLink(today)`.
5. `HomeScreen.tsx`, `JoinCard.tsx`, `seo.json`, and a copy guard test.

Task 1 ships first, on its own branch.
