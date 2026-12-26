# Own activities: "Done something else today?"

Status: approved by Khairul and Ren, 2026-12-26. Both parts are built on `feat/own-activities`, not released.
Mock: https://claude.ai/artifact/KcL7iiWB4sDDayRG5rGB1z

## Why

A Member who did her own yoga class ticks Bestie's Pilates, because nothing else lets her say what she did. That records
something false and teaches Bestie the wrong thing. Ren asked for a way to add her own activity. Khairul's worry is that logging
what she would do anyway defeats Bestie's purpose: ideas for the rest of her day. So her own activity counts, and most of Bestie's count double.

## Goals

- She can add something she did in two taps and a few words.
- It counts towards her Profile and Status, and Bestie learns from it.
- What Members do becomes a source of ideas for the Catalogue: activities on our word list that Bestie does not suggest yet.

## Not goals

- Check-in and today's plan do not change. The section never adds a card to the plan.
- No list of kinds, "Who with?", usual activities, separate note, Share button or Add button. All were tried and cut as too much.
- No AI service. Her words never go to another company.
- No badges, reminders or streak for adding activities.

It fails if ticks on Bestie's own suggestions fall while these entries rise.

## Decided by Khairul and Ren (2026-12-26)

- It sits right below the recommendations, above Your Journal.
- She types, then picks one Pillar. A photo is optional.
- It earns towards her Profile and Status.
- Bestie takes only parts of what she typed (activity, area) and turns them into an idea: "Met Sara at JLT for padel" becomes "Play padel at JLT".
- No message each time that parts are used, and no repeated "Only you can see this" after saving.
- The privacy page says it in one short line, without the details.
- Ideas are filtered, rephrased and approved before Bestie suggests them.

## What she sees

Signed-in Members with a Check-in today, including when the plan came back empty and during Wrap-up. Visitors do not see it.

1. Heading "Done something else today?" and one box: "For example, padel with friends".
2. Once she types, "Tap where it fits best" and Move, Meal, Me Time, Meet. The tap saves it.
3. A ticked card with her words, the Pillar, "Add a photo" and "Undo". The button becomes "Add something else".
4. If saving fails: "That didn't save. Tap a Pillar to try again." Her words stay in the box.

Undo works on the same Dubai day, deletes the photo and puts her words back in the box. Entries show in Your Journal with everything
else, in her words. Your Journal already says "Only you can see this", so nothing repeats it. Points are never mentioned.

## Rules

| Rule | Value |
|---|---|
| Text | 1 to 80 characters after trimming |
| Points | 5, to the one Pillar she picked |
| How often | The first own activity in each Pillar each Dubai day. Later ones are saved without points, and she is not told |
| Meals | An own Meal also earns nothing if a Bestie Meal already earned at that mealtime |
| Effect on Bestie's ticks | None. A Bestie activity still earns its usual points after an own one |
| Ring, Full days, hours, badges, Streak, fast-tick flag | Not affected |
| Most entries a day | 10, to stop runaway use |
| Photo | As for ticks: JPEG, private, location removed. The 12-month clean-up is GitHub #96, not built yet, and must cover these photos too |

Five points because zero would send her back to the false tick, and ten would let daily yoga alone reach Glowing in 16 days.
Bestie's light activities and reach-outs also earn 5, so for those the two are equal. That is accepted.

## What Bestie picks out

A list in our own code, matched on whole words, ignoring case. It takes at most: one activity (the first she mentions), one Dubai area
from the app's existing list, and whether she was with someone ("with" or "met"). Names, venues, anything about health or religion, and everything else are
ignored. Each activity has its words, a phrase ("Play padel") and, where an honest match exists, the Catalogue items it equals. Padel is
never linked to a gym class. Traps such as "ran errands" get their own tests. No match is fine: only the Pillar counts.

The first list (`2026-12-26-own-activities-word-list.md`) has about 180 activities, drafted by Claude and approved by Khairul and Ren before release.

## What Bestie learns

Only with "Make Bestie mine", and only from the day she gave it:

- A matching Catalogue item is lifted from the next day, as a completed one is, fading over 30 days. It does not rest for 7 days.
- The entry counts for its Pillar when Bestie works out her least-used one.

Without any consent, as with rest today: a matching item is not suggested again the same day if she checks in again.
This applies only to plans made from the Pillars she picks, so `bestie-11` becomes `bestie-12`. The frozen `bestie-10`, for old copies of the app, does not change.

## Ideas for the Catalogue (part 2)

Admin gets a list, "Ideas from Members", with one row for each activity and Pillar: the phrase, how many times it came up, how often with someone,
and the areas mentioned ("Play padel: 4 times, 3 with someone, JLT 2"). It never shows who, when, her words or her photo. It is counted live from the entries, so an undone
entry or a deleted account leaves it by itself. Activities the Catalogue already has are left out.

Only entries from Members whose "Make Bestie mine" is on are counted. Switching it off takes hers out. This keeps the privacy page true.

**Limit:** an activity that is not on our word list never reaches this list, because nobody reads her words. We only see how many were missed.
New words come from Khairul, Ren and Claude.

Khairul or Ren taps "Use it" or "Not for Bestie". A used idea is a lead, not an activity: Claude then checks that it is real, open and
priced right, and writes the title, time, cost and energy. It goes live the way activities do today, after a second yes.
Its word in `activityWords.ts` is linked to the new activity in the same change, which takes it off this list.

With about 15 Members, a rare idea could still hint at who did it. Showing no date is the protection for now.

## Privacy

One line on the privacy page, close to Khairul's wording, in the list under "If you tick 'Make Bestie mine', you let Bestie:"

> learn from what you add, without your name, to make Bestie better for everyone.

A yes given before this line was added still counts. The page changes before the first entry can be made.

Her typed words and photo are masked from session recordings, and analytics gets only the Pillar. Nobody reads her words in Admin.

## Approaches

How she enters it:
1. **Type, then tap a Pillar (chosen).** Covers anything. Bestie learns less from words it does not know.
2. Tap only, about five activities per Pillar. Cleaner data, but the list grows back into a form.
3. An AI service reads it. Understands more, but costs money and sends her words out.

Where it is stored:
1. **Its own table (chosen).** Every reader of the plan stays untouched.
2. A hidden Suggestion with a Completion. Less new code, but it leaks into the plan, ring, hours, badges and learning, each needing an exception.

How ideas are collected:
1. **Counted from the entries (chosen).** Nothing to clean up after an undo or a deletion. Only the decision is stored.
2. A copy in the existing review queue. That queue needs a website and records who sent it.

## For the builder

- New table `bestie.own_activities`: member (deleted with her account), Dubai day, text, Pillar, activity key, area, with someone, photo path,
  created and undone times. Same access rules as `completions`: the edge function only.
- `bestie.points` gains `own_activity_id`. A row must have exactly one source, a Completion or an own activity, with the same
  one-award and one-reversal limits. The ledger stays append-only, and account deletion must still cascade.
  `points_has_completion` has to be replaced, not only added to. The old server still works, because it always writes a Completion.
- Saving runs under her member-row lock, so two taps cannot both earn. Then settle Levels and Status as a tick does, including the Status moment.
- Journal paging must merge both sources by time without losing or repeating entries.
- Photos reuse the tick's upload, stripping, signed links and 12-month rule. The path must not clash with a Completion's.
- Deleting a Member's rows does not delete her photo files today, for ticks either. Not solved here; the account-deletion work must cover both.
- Part 2 stores only decisions, keyed by activity and Pillar.
- GLOSSARY: add **Own activity**; change **Completion**, **Journal** and **Profile**, which today say only Completions grow her Profile.

## Tests that matter

The points rules, including undo and add again, two at once, and midnight in Dubai. Words that must never leave the entry (names, health).
The plan, ring, hours, badges and Streak staying the same. Learning with and without consent. Account deletion. Journal order across pages.

## Order and release

Part 1 is adding activities, photos, points, learning and the privacy line. Part 2 is the ideas list. Each is built on a branch and goes live only on
Khairul's yes: database, then server, then Admin (part 2), then the web app. The old server keeps working after the database change.

## What to watch

- Ticks on Bestie's suggestions against own activities, per active Member.
- How many entries had no known activity, as a count only. If it passes a third after 20 entries, add words.
