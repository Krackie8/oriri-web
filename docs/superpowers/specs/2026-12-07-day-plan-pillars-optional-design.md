# A Day plan covers only the Pillars that fit her (design)

**Date:** 2026-12-07. **Asked by:** Ren, through Khairul. **Approach chosen:** A.

## Why

Bestie should plan the day around what the Member said: energy, time, budget and goal. Today a full
Day plan always fills all four Pillars. When nothing fuller fits, it adds a light fill-in, and for
Meet up that is always "Message a Stepsister" (17 of 17 Meet up cards so far). Stepsisters is one
community Oriri is building, not something every Member is part of. Meet up means any time with
other people, and Stepsisters is one activity among them.

## Goals

- A Pillar is in the plan only when something fits her input. If no Meet up fits, the plan has no
  Meet up. The same goes for Move, Meal and Mindset.
- Light versions (stretch, smoothie, journal, message a Stepsister) are ordinary picks. They get in
  only when they suit her goal and energy. They are no longer automatic fill-ins. The quick
  pick-me-up items, such as call a friend, stay in pick-me-ups only, as DEC-049 promised.
- The Stepsisters meetup and the friend walk are offered for every goal, not only Connect, and are
  ranked like any other activity.

## Non-goals

- New Meet up items in the Catalogue. Broader Meet up content (coffee with a friend, a class with
  a friend, partner events) is Ren's to add later.
- Renaming "Message a Stepsister". That copy is Ren's call.
- The quick pick-me-up (DEC-049). It already skips Pillars and stays as it is.

## Anti-goals

- An empty plan. There is always at least one pick.
- Stepsisters pushed ahead of other activities because of where it comes from.

## Approaches considered

- **A, chosen:** light versions become normal picks, so any Pillar can be left out.
- **B:** only Meet up becomes optional, and the other three keep their fill-ins. Rejected because
  Ren said Bestie doesn't have to cover all four Pillars.
- **C:** no light versions in a full plan. Rejected because a short day could end up with one or two
  cards and no small wins.

## The design (`supabase/functions/server/bestie.ts`, `fit`)

1. **One pass per Pillar, in the current order** (Meet up first when her goal is Connect).
   - Candidates are the full items that fit today's rules, plus light items whose goals include her
     goal.
   - Every candidate must fit her energy, her remaining time and her remaining budget.
   - Ranking (`better`) is unchanged, except that a full item beats a light one at equal standing.
2. **No time is held back for fill-ins.** The `reserveAfter` term goes, and so does the second loop
   that forces a light version into every empty Pillar. That loop also throws when the Catalogue has
   no light fallback, and that throw goes too.
3. **A Pillar with no candidate is left out.**
4. **Never empty.** If nothing was picked, take the quickest light item that fits her time, as
   `quickFit` already does.
5. **"Short on time" stays accurate.** A light pick keeps its "Short on time today" reason when a
   fuller item for that Pillar would have fitted her budget but not her time.
6. **The Connect-only gate goes.** `offered()` keeps the energy check and drops the rule that items
   whose only goal is Connect are offered only to Members who picked Connect.
7. **The engine version is bumped,** and the fingerprint test is updated as it requires.

## Changed while building (my call, flagged to Khairul)

- **Her goal now ranks above two-Pillar items.** With only steps 1 to 7, every full plan still had
  a Meet up (180 of 180 inputs). It came from the friend walk or the run club, because those
  two-Pillar items won the Move slot whatever her goal. With her goal ranked first, Meet up appears
  in 107 of 180 inputs: every Connect day, and 12 to 25 of 36 for the other goals. It is spread
  across Stepsisters (40), the run club (36) and the friend walk (31).
- **"Short on time" needs a fuller pick she would have got** (one that ranks above the light pick)
  that fitted her budget but not her time. Otherwise a light version that won on her goal would
  wrongly blame her time.
- **Short days can be one card.** For example, a 30-minute swim on a 30-minute Recharge day.

## Left alone

- Swap still offers a light version of the same Pillar as one of its options.
- The new-for-you slot.
- `isQuick` and `quickFit`. The quick pick-me-up threshold stays as it is.
- The front end. It already shows plans with fewer than four cards, because the quick pick-me-up
  makes them.

## Left to the builder

- Test cases:
  - a 120-minute Unwind day with no Meet up fitting has no Meet up card;
  - a Connect day can get the Stepsisters meetup or the friend walk;
  - a day where nothing fits still gets one pick;
  - the existing four-Pillar cases that are still valid keep passing.
- A vault decision note, DEC-051, that replaces the "every Pillar gets a light version" part of
  DEC-007.
