# Own activities, part 1: implementation plan

> **For agentic workers:** built natively in one session (superpowers:executing-plans), then one fresh reviewer on the whole branch.

**Goal:** a Member adds something she did, picks one Pillar, and it counts and is learned from.

**Architecture:** entries live in their own table, so every reader of the plan stays untouched. Points go into the same ledger, from a
second kind of source. A pure word list picks out the activity and area.

**Tech stack:** Postgres 17 (Supabase), Deno edge function, React, vitest.

**Spec:** `docs/superpowers/specs/2026-12-26-own-activities-design.md`

## Global constraints

- Text 1 to 80 characters. 5 points, first own activity per Pillar per Dubai day. An own Meal earns nothing if a Bestie Meal earned at that mealtime. 10 live entries a day.
- Never touches the ring, Full days, hours, badges, Streak or the fast-tick flag. Points are never mentioned on screen.
- Nobody but her sees her words. Logs and analytics never carry them.
- `bestie-10` does not change. `bestie-11` becomes `bestie-12`.
- Local branch only. No push, no deploy, no live database change.

## Review focus

1. The app re-sends a save after a lost reply: one entry, one award. (The browser names the entry's id.)
2. Undo, then add again the same day: it earns again, and Levels follow.
3. An entry just before midnight in Dubai cannot be undone after it, and does not use up the next day's points.
4. "ran errands", "coffee after my scan": no running, and nothing about the scan leaves the entry.
5. Own entries and ticks mixed across Journal pages: none lost, none twice.

## Tasks

- [x] **1. Database.** `supabase/migrations/20261226000100_bestie_own_activities.sql`: table `bestie.own_activities`; `points.own_activity_id`;
  `points_has_completion` replaced by `points_one_source`. Test: `supabase/tests/own_activities.test.sql`, run by `supabase/twin/run.sh`.
- [x] **2. Word list.** `supabase/functions/server/activityWords.ts`: `ACTIVITIES`, `pickOut(text): { activity: string | null; area: string | null; withSomeone: boolean }`, `slugsOf(activity)`.
- [x] **3. Server.** `ownActivities.ts`: `addOwn`, `undoOwn`, `ownToday`, `addOwnPhoto`, `deleteOwnPhoto`. `bestie.ts`: store methods `addOwn`,
  `ownActivity`, `ownActivities`, `undoOwn`, `setOwnPhoto`; Journal merge (`own: true`); learning in `context()` for focus plans only. Routes in `index.tsx`:
  `GET|POST /bestie/own`, `POST /bestie/own/:id/undo`, `POST|DELETE /bestie/own/:id/photo`.
- [x] **4. App.** `functionClient/bestie.ts`: `own`, `addOwn`, `undoOwn`, `addOwnPhoto`, `deleteOwnPhoto`. `bestie/OwnActivities.tsx` under the
  recommendations in `DayScreen.tsx`. Journal: own photos removed through their own route; her words masked from recordings.
- [x] **5. Words.** Privacy line, GLOSSARY.
- [x] **6. Checks.** All tests, build, Deno check, twin, one independent review, then a look at the real screen.

## Release (only on Khairul's yes)

Database, then `make-server`, then the web app. Undo: put the old web app and server back. The table and column can stay: the old server never reads them,
and Levels keep counting points already earned.
