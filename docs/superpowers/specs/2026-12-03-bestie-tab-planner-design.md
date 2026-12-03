# Bestie tab → today's planner

Approved by Khairul on 2026-12-03.

## Why

Bestie is the core of Oriri, but `/bestie` shows only a name card and the Stepsisters meetups, which Home already
shows. The check-in and Day plan, where Bestie actually works, live at `/plan/inputs` and `/plan/day` and are not a
tab. The Bestie tab should be the daily place for today, for Members and visitors alike.

## Who sees what

1. **Visitor:** lands straight on the check-in (no intro first). After it they reach "Almost there" with the number of
   picks, then "Join free to keep your plan". After Joining they see that plan. (Unchanged behaviour of the planner.)
2. **Member with no plan today:** the same check-in, with her morning card and streak, then her plan. No sign-up step.
3. **Member with a plan today:** her plan for today (tick off, swap, proof, journal).

## Approaches

1. **`/bestie` shows the existing planner (picked).** Reuses the check-in and Day plan screens; `/plan/*` keep working,
   so the push nudge link, emails and the GA4 funnel stay steady for the 12-08 comparison. Trade-off: the address
   reads `/plan/day` once she is in her day.
2. Move the planner's addresses under `/bestie` (`/bestie`, `/bestie/day`) with redirects. Tidier, but touches the push
   link, the funnel steps, SEO pages and many tests. Rejected: more risk for little user-visible gain.
3. A new "today" summary page that taps through to the Day plan. Rejected: rebuilds what the Day plan and morning card
   show, and puts a tap before the real thing, against "straight to the check-in".

## What gets built

- `/bestie` decides by viewer: visitor, or Member without today's plan → the check-in; Member with today's plan → her
  plan.
- The tab bar stays visible on `/bestie` (Claude's call): tapping a tab should not hide the tabs. `/plan/inputs` keeps
  its current behaviour.
- The Bestie tab is shown as selected on `/bestie`, `/plan/inputs` and `/plan/day`.
- The Stepsisters meetups move to a section on Home, with the "New dates go up on @ren_reset" line. Old
  `/bestie#stepsisters` links and event share links (`/bestie?event=…#stepsisters`) are sent there, and the event's
  booking still opens. Internal links (`engine.ts`, `picks.ts`, `HomeScreen.tsx` directory, footer in `Chrome.tsx`,
  `DayScreen.tsx` today's event, `eventShareUrl`) point at the new place.
- The name card on `/bestie` goes; Profile covers it.
- The `/bestie` title and description in `seo.json` change to planner wording.

## Goals, non-goals, anti-goals

- **Goal:** tapping Bestie gets anyone to today's plan, or to the check-in that makes it, in one tap.
- **Non-goals:** changing the check-in or Day plan screens themselves; moving `/plan/*` addresses; renaming analytics
  events; redesigning Home beyond the meetups section.
- **Anti-goals (failure even if it works):** a meetup or event share link that breaks, or booking that stops opening;
  a funnel step change caused by this work.

## Left to the builder

- The exact mechanism for forwarding old meetup links (the hash never reaches the server, so it is client-side).
- Tests for the "who sees what" decision and for the link forwarding.
