# Glossary

Domain language for Oriri. Use these terms in code, issues and reviews.

**Wellness site**: the live Oriri product, routed by `WellnessSite.tsx` (home, Plan, Bestie, Membership, Shop, Podcast, About, Profile). All new work targets it. Podcast and Nourish will return as features *inside* the Wellness site.
_Avoid_: "the new app".

**Legacy app**: the older podcast/Nourish/VIP app rendered by `App.tsx` for any non-Wellness path. Frozen: no new features, not migrated to the Function client; its features get rebuilt inside the Wellness site.
_Avoid_: "the old site", "AppLayout".

**Function client**: the single client module through which the Wellness site talks to the edge function `make-server-a278ea32`. Callers use named domain actions; only the Function client knows paths, auth and the Relay.

**Relay**: the same-origin path `/api/fn/*` (`.htaccess` → `public/api/fn.php`) that proxies calls to the edge function, because iPhone Safari drops some cross-site requests after preflight. Falls back to a direct call when broken.

**Free day**: legacy term for the free Bestie day a visitor claims with an email; it is becoming simply joining Oriri (free daily Bestie). A Free day claim never creates an account. When the same email later Joins, her Free day lead is marked joined and stops being treated as a lead.

**Join**: how a woman becomes a Member: she signs in (email magic link or Google), confirms she is 18 or older, picks her Home area and gives her Consents. Joining twice changes nothing.

**Invite link**: a Member's personal link, `oriri.me/join?ref=<code>`, which her Status share also carries. She can reset it; after that the old link credits no one new.

**Invite**: a woman who finishes Join through a Member's Invite link within 30 days of first opening it is credited to that Member, once. The Member sees only how many joined, never who. There are no rewards in v1.

**Home area**: the part of Dubai a Member picks when she Joins, from the same list of areas the Check-in uses. Suggestions use it when location is off.

**Consent**: one separate permission a Member gives or refuses (terms, location, wellness signals, personalisation, push, marketing), recorded with the version of its wording and when she gave it. Terms is required to Join; the rest are optional and start off.

**Bestie**: Oriri's recommendation engine and the heart of the product. From a member's Check-in it suggests things for the Pillars in her Focus, in her current city, then learns from what she accepts, skips and completes.
_Avoid_: "the AI", "the algorithm".

**Member**: a woman with an Oriri account. Her Free day is the first day of her membership history, not a separate lead.
_Avoid_: "user" in product copy, "lead" once she has an account.

**Check-in**: what a Member tells Bestie before it suggests: her energy (mood), her Focus, the time she has and her budget.

**Focus**: the 1 to 4 Pillars she picks at Check-in. Bestie plans only those. One Pillar gives Bestie's pick and up to two other recommendations, and she may do any or all of them; two or more give one card for each Pillar that fits. A Check-in made before Focus existed holds a goal instead.
_Avoid_: "goals" in product copy.

**Pillar**: one of the four areas Bestie suggests in and a Member grows in, always in this order: **Move** (activity: a walk, a stretch, a class), **Meal** (a place to eat or something to eat or drink), **Me Time** (what she does mostly on her own, for herself: a podcast, a book, a journal, a massage, a spa visit; stored as `mindset`), **Meet** (time with anyone who matters to her, in person or on a call; stored as `meet_up`).
_Avoid_: "Mindset" and "Meet up" as Pillar names. An event people attend is still a meet-up.

**Day plan**: the Suggestions Bestie makes from one Check-in, for the Pillars in her Focus, fitted together into her time and budget. A Pillar with nothing that fits is left out, so a plan can be empty. A Member has one active Day plan per day; checking in again replaces it.

**Catalogue**: Ren's list of things Bestie can suggest, each tagged with its Pillar(s), cost, duration, energy fit and goals. Bestie suggests only from the Catalogue.

**Light version**: a short, free Suggestion (a 5-minute listen, messaging a friend) that Bestie offers for a Pillar in her Focus when nothing fuller fits her time or budget. It earns fewer points.

**Engine version**: the name of the set of rules Bestie used to build a Day plan, recorded with every Suggestion so Suggestions made by the same rules can be compared. It changes when the rules change, not when the Catalogue does.

**Suggestion**: one thing Bestie offers for one Pillar after a Check-in. A Member accepts, swaps or skips it.

**Completion**: a Member marking a Suggestion as done, with Proof. Completions and Own activities grow her Profile.

**Own activity**: something a Member did that Bestie did not suggest. She types it and picks one Pillar. It goes in her Journal and counts towards her Profile and Status, usually half as much as a Completion. It never touches her Day plan, its ring, her badges or her Streak. Bestie takes only the activity and area from her words; nobody reads them.
_Avoid_: calling it a Completion, which always answers a Suggestion.

**Proof**: what backs up a Completion. How strict it must be depends on what the Completion unlocks: a light check (tick, optional photo, sanity limits) for Levels; strong evidence (venue location, QR code at a meet-up, health data) where a real reward is at stake.

**Reflection**: the one line a Member may write on a Me Time Suggestion done on her own, such as a podcast, a book or a journal. It is optional and for her Journal. The tick marks it done and earns the points, as for any Me Time.

**Journal**: a Member's private record of her Completions, Own activities, photos and Reflections.

**Met at Oriri**: the badge a Member earns by scanning the QR code at an Oriri or partner meet-up. It is the only trust mark other Members see by default.

**Morning with Bestie**: the daily card (a line from Bestie, today's hints, this week's meet-up) with the Check-in underneath. The reason to open Oriri each morning.

**Wrap-up**: the evening moment when a Member ticks off her Completions.

**Streak**: the run of days on which a Member checked in, with one free rest day per week. Ticking is not needed to keep it. It never affects Levels.

**Profile**: a Member's growth across the four Pillars, shown as a spider chart.

**Level**: a Member's standing in one Pillar (1–10), earned through Completions and Own activities. Levels never go down.

**Status**: the title a Member's Levels give her, made of a Shape and a Tier (e.g. "Radiant Social Mover"). Names to be decided.

**Shape**: the part of a Status that says where a Member is strongest: one Pillar, a pair of Pillars, or Balanced.

**Tier**: the part of a Status that says how far a Member has grown: Rising, Glowing, Radiant or Iconic. She reaches a tier by whichever route comes first: total Levels across the four Pillars (9, 18, 28), one Pillar (Level 4, 8, 10) or, for Radiant and Iconic, two Pillars (both at Level 6, then 8). Her Profile shows her nearest route to the next one.

**Membership**: the paid tier on top of free daily Bestie (AED 30 a month). It lets a Member see and steer what Bestie has learned, plan her week ahead, keep her full history and use partner perks.
_Avoid_: "premium", "VIP" (VIP belongs to the Legacy app).

**City**: where Suggestions come from, taken from the Member's current location. Dubai only for now.
