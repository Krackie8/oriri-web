# Bestie as a game: grow, collect, show off, belong (design)

**Date:** 2026-12-18. **Asked by:** Khairul. **Status:** draft, waiting for Khairul's approval.
**Scope of this doc:** the whole game, as a direction, plus **step 1 in enough detail to plan its build**.
Steps 2 to 4 each get their own short design and plan before they are built. Nothing is built until Khairul
starts it (DEC-059).

## Why

None of the 8 women Ren invited came back (DEC-061). They had no reason to open Bestie a second day. People
come back for a reason before they come back from habit, and wanting to compete, collect, be rewarded,
be seen and belong are reasons people already have. Pokémon GO is the model. People walked for hours, not to
exercise but to hatch an egg, and the walking was a side effect of the game. Bestie should work the same way:
the wellness is the side effect, and the game is the reason.

Pokémon GO also lost most of its daily players within months of launch. Novelty got people in; the social
parts (raids, friends, events) kept the ones who stayed. So the game hooks her and belonging keeps her.
This design needs both.

**Success looks like:** Members open Bestie on most days because something is waiting for them: their next
Level, their Circle's streak, a new place to collect, a reward. Measured as daily Check-ins per Member and the
share of new Members who check in on day 2 and day 7, against the figures before step 1 ships.

## What she's chasing (Khairul's words, from the design talk)

Three weeks in, when she opens Bestie in the morning she is chasing **her next Level, her Circle's streak and a
reward**. After that she wants to **grow her collection**: look for where the rare things are, explore new places
to "spin" them, and earn more rewards.

## The game, in five parts

### 1. Grow (exists today, made louder)
Levels 1–10 per Pillar, the spider chart and Status (Shape + Tier) stay as they are. What changes is that growth
gets **moments** (see "Decisions this changes").

### 2. The daily game (step 1)
- **The ring.** Today's plan as a ring: one slice for each Suggestion in today's plan (2, 3 or 4, since Bestie
  plans only the Pillars that fit her, DEC-051). It closes when every Suggestion in the plan is complete.
  A closed ring is graded by the minutes she completed that day: **Light day**, **Full day** or **Big day**
  (Khairul).
- **Hours with Bestie.** A lifetime total of minutes completed, tracked silently and never shown to her, with
  hidden milestone badges that arrive as a surprise (Khairul).
- **Day-one progress.** She leaves her first Check-in with a slice already filled and her first badge.
- **Badges.** A badge shelf on her Profile.
- **Surprise drops.** Some Completions, unpredictably, drop a surprise badge.
- **Profile picture.**

### 3. Collect and show off (step 2)
- **The collection is Dubai.** Each Catalogue place she visits and completes with a **snap** (a photo taken there,
  with a location check) goes into her collection and earns that place's badge. A Completion done away from the
  place still grows her Levels but does not enter the collection.
- **Rarity:** common (places near her, everyday), rare (another part of the city, or new to the Catalogue),
  limited (one-off events and seasonal sets).
- **Sets:** curated groups, e.g. "5 sunrise spots", "Every Pillar in Jumeirah". Finishing one earns a set badge.
- **Public profile, seen by all Members** (Khairul): photo, Status, spider chart, collection, sets, badges and
  Circle, then her **Showcase**: 6 photos she picks from her Journal and can change any time. Then "Share my
  profile".
- **Profile card** she can share to Instagram and elsewhere: picture, Status, badge count and Showcase, linking
  to Bestie with her Invite link (like today's Status card).

Profile layout (Khairul's order):

```
 (photo)  Sara · Glowing Nourisher
              Move
               /\
     Meet up  <  >  Meal          Level 7 · 5 · 4 · 3
               \/
            Mindset
 Collection 42 · Sets 3 · Badges [🏖][☕][🧘][🌅] …
 Circle: Jumeirah Sunrise Club (5)
 ─────────────────────────────────────────
 Showcase (her 6)
 [photo] [photo] [photo]
 [photo] [photo] [photo]
 ─────────────────────────────────────────
          [ Share my profile ]
```

### 4. Belong (step 3)
- **Circles** of 4–6 women. Two ways in: **friends** (she starts one and invites with her link) or **suggested by
  Bestie** (the default for a Member with no Circle). Bestie **suggests**; nobody is put in a Circle without
  saying yes.
- **Matching** (Khairul): nearby location, shared activity interests, shared Completions, and anything else that
  relates women. Proposed extra signals: similar Status Shape, similar Check-in times, places in common,
  language. Location is matched by **area**, never exact distance.
- A suggestion shows each woman's photo, first name, Status and what they share ("3 places in common"). One tap
  to join. The Circle starts when 3 have said yes.
- **Circle streak:** kept on a day when **at least half the Circle** completes at least one Suggestion
  (Khairul). One Circle rest day a week, used automatically. **Nobody is named as the one who missed**: the
  Circle sees "3 of 5 today · 1 more keeps the streak", never who. Circle badges at 7, 30 and 100 days.

### 5. Friendly recognition (step 4)
No leaderboards and no rankings (Khairul). Instead, **weekly spotlights**: "Top Movers in Marina this week",
"Most active Circle in Jumeirah".
- Up to 3 women per Pillar per area, and 1 Circle per area. Nobody sees a full ranking or their place in one.
- Counts effort with Proof only: Completions, and places collected with a snap.
- A spotlight earns a lasting badge, e.g. "Top Mover · Marina · Wk 51".
- Refreshes every Sunday evening (Dubai). Bestie can nudge her: "you're 2 Moves from the spotlight".
- She can turn off being named in spotlights (on by default, one setting).

### Rewards (Khairul)
In-app first: badges and the collection itself. **Partner rewards** (a free class, a coffee) once Oriri has
enough Members to bargain with, then **sponsored rewards** as a revenue line. Real rewards need stronger Proof
(venue check, QR code), as the glossary already says.

## Goals, non-goals, anti-goals

**Goals:** a daily reason to open Bestie; visible growth; something to collect; something to show off; a group
to belong to; friendly recognition.

**Non-goals (for this direction):** partner and sponsored rewards (step 5, later); a paid tier; chat inside
Circles (decided in step 3's own design); a map screen (decided in step 2's own design).

**Anti-goals: if any of these happen, it has failed, even if it works:**
- **Body comparison.** Nothing ranks or shows weight, calories, steps or looks.
- **Guilt.** No "you broke the streak", nobody blamed, nothing that looks back at a miss. Streak lines look
  forward (DEC-013).
- **Tracking women.** No one can learn where or when a Member goes: no exact location, no visit times, and a
  place reaches her public profile only a day after the visit.
- **Cheap points.** Anything that earns status must be backed by Proof. Points that can be farmed with taps make
  status worthless (`only-reward-what-is-expensive-to-fake`).
- **Individual rankings.** Women are never ranked one-on-one; recognition names a few, and Circles compete as
  teams.

## Decisions this changes (to record as a new DEC once approved)

- **DEC-003, "her Profile is private to her":** step 2 makes part of it public to Members (photo, Status, chart,
  collection, badges, Circle, Showcase). Her Journal, reflections, Check-ins and plans stay private.
- **Quiet growth (DEC-052, and "a level-up is an inline note, not a moment"):** reversed for the game's key
  events. A closed ring, a new badge, a level-up and a Status change each get a short moment. They use the
  DEC-055 motion system and respect reduced motion.
- **Glossary "There are no rewards in v1":** badges become the first rewards.
- **DEC-061 Circles trial:** it can still run now without app changes (WhatsApp groups hosted by Ren). It should
  be used to learn how women want to be matched before step 3 is designed.

## Approaches considered

- **A. One big release.** One launch moment, but months before anyone sees it, and on day one matching and
  spotlights would be empty because there are too few Members.
- **B. Solo first, then social as Members grow. Chosen by Khairul.** Every step works with the Members Oriri has
  at the time, and sharing in step 2 brings in the crowd that steps 3 and 4 need. The cost: belonging, the real
  gap, arrives third.
- **C. Circles first.** Goes straight at belonging, but Bestie-suggested Circles need nearby Members Oriri does
  not have yet, and a Circle has little to do together without the ring, the collection or a profile.

Order under B: **1** the daily game → **2** collect and show off → **3** Circles → **4** spotlights →
**5** partner, then sponsored, rewards.

## Step 1 in detail: the daily game

### What she sees

**The ring** sits at the top of the Bestie tab (the Day screen), above the plan:

```
      ◔  2 of 3 done today
   [Move ✓] [Mindset ✓] [Meal ·]
```

- One slice per Suggestion in today's plan, coloured by its Pillar, filled when that Suggestion is complete.
  A Suggestion with two Pillars is one slice.
- A swap or undo updates the ring at once.
- When the last slice fills: a moment (the ring closes and glows), and the line names the day's grade.
- **The ring's weight (Khairul, approach A).** A closed ring is graded by the minutes of the Suggestions she
  completed that Dubai day (each Suggestion's Catalogue minutes, which `readyAt` already makes her wait out):
  - **Light day:** under 30 minutes. The ring closes in a soft colour.
  - **Full day:** 30 to 89 minutes. The ring closes in full colour.
  - **Big day:** 90 minutes or more. The ring closes in gold.

  A Light day still closes the ring and keeps her Streak, so a busy day is never punished. It just doesn't climb
  the Full day ladder.
- **Hours with Bestie (Khairul, from approach B).** The server keeps a lifetime total of the minutes of every
  Completion she has made, ring closed or not. **It is tracked silently**: no counter on her Profile or anywhere
  she can see it, so the profile stays uncluttered and the milestones are a real surprise. At 10, 25, 50, 100 and
  250 hours a special badge drops (e.g. "100 hours with Bestie"), with its moment. The badge itself shows in her
  badges like any other. Admin can see the totals. Like the
  Full day count, hours count from step 1's launch, with no backfill. *(Claude's call, 12-18 plan review.)* *(The milestone hours are Claude's
  call.)*
- With no plan yet today, the ring is empty and the button says "Plan my day".
- In step 3, the Circle line appears under the ring. It is not part of step 1.

**Day one.** Right after her first-ever Check-in, before her plan, Bestie offers **"Take one minute with me"**:
a 60-second guided breath, done in the app. When it finishes it counts as a Completion of a light Mindset item
(a new Catalogue quick item, `firstbreath`), added to today's plan as its own Suggestion. She lands on her plan
with one slice already full and the **"Hello, Bestie"** badge. She can skip it; then she just gets her plan.
It is offered only once, ever.

**Badges.** A new "Badges" row on her Profile, under her Status. In step 1 her Profile is still private, so only
she sees it. Step 1 badges:

| Badge | Earned by |
|---|---|
| Hello, Bestie | finishing the first-breath minute |
| That's me | adding a profile picture |
| Full day ×1, ×7, ×30, ×100 | that many Full or Big days |
| Big day ×1, ×7, ×30 | that many Big days |
| 10, 25, 50, 100, 250 hours with Bestie | reaching that lifetime total (hidden until earned) |
| Surprise badges | dropped at random by Completions (below) |

Every badge has a name, a small drawing and one line saying how it was earned. A badge she hasn't earned shows
as a locked outline only for the Full day and Big day ladders (so she can see what's next). Hours badges and
surprise badges stay hidden until earned.

**Surprise drops.** After a Completion, there is a small chance (about 1 in 8) that it also drops a surprise
badge from a pool Ren names and approves (e.g. "Early bird" for a Completion before 8 am, "Heat hero" for an
outdoor Move on a hot day, "Hidden gem" for a Suggestion marked new for her). Each surprise badge can drop
once. When the pool is used up, nothing drops. The drop appears in the Completion's moment.

**Profile picture.** On her Profile she can add, change or remove a photo. It is cleaned the same way as a
Completion photo (redrawn on the phone, all metadata dropped, `photo.ts`, and stripped again on the server),
cropped square, and stored privately. In step 1 only she sees it, on her Profile and the Bestie tab. Adding the
first one earns "That's me".

### Rules
- **The ring closes** when every Suggestion in today's plan has a Completion. The first-breath item counts as
  one Suggestion on day one, but its minute doesn't count towards the grade or the hours. A swap changes what is
  needed. All days are Dubai days.
- **The grade** uses all of that day's Completions, across replaced plans, so checking in again never lowers
  it. It is fixed when the ring first closes and goes up (never down) if she completes more that day.
- **The ring shows the active plan.** If she checks in again, the ring shows the new plan. *(Claude's call.)*
- **A closed day is recorded once per Dubai day and stays.** The first time the ring closes that day, the server
  records the day and its grade. An undo can reopen the ring on screen, but it doesn't lower the count or the
  grade, and closing the ring again (or on a second plan) the same day adds no second day. The ladder badges
  trigger from that record and are never taken back. An undone Completion's minutes do leave the hours total. No backfill: everyone's count starts at zero when step 1 ships. *(Claude's call.)*
- **Surprise drops can't be farmed.** One roll per Suggestion per Dubai day. An undo takes back a drop made by
  that Completion, and the badge goes back to the pool. Completing it again the same day does not roll again.
  Only Completions that earn points can drop: not a Mindset tick without a Reflection, and not the first-breath
  minute. *(Claude's call.)*
- **The first-breath minute is offered to any Member who has never been offered it**, at her next Check-in. So
  the existing Members get it too. *(Claude's call.)*
- **Visitors** (who check in without Joining, ADR 0003) see the ring and can take the first-breath minute, all
  in the browser. They earn no badges and no count, and the ring says "Join to keep your Full days". Once she
  Joins, she has already been offered the minute. *(Claude's call.)*
- **The ring replaces the Day screen's "Tap & track" card** (`Tracker`, `tracker.ts`): its percentage ring,
  per-Pillar rings and device-only "day streak". Only the server Streak remains, so she never sees two rings
  or two streaks that disagree. *(Claude's call.)*
- Full days and badges **never change Levels or points**. Levels keep their current rules.
- Completions keep their current Proof and timing rules (`readyAt`, reflection rules, caps). The ring shows what
  the server says is done.
- The server decides badges and drops, never the browser.
- The ring and Full day count need no personalisation Consent: they are a record of her day, like the Streak.

### Moments
A short moment, at most about 1.5 seconds, for: the ring closing, a badge earned (including a surprise drop), a
level-up, and a Status change. Each can be dismissed with a tap. With reduced motion on, it shows as a still card.

### Measuring
Admin gets: closed rings per day, split into Light, Full and Big; the share of new Members who take the first-breath minute; and day-2 and day-7
return rates for Members who joined before and after step 1.

### Left to the builder
- Table and route names, and where the ring component lives.
- The exact drawing of the ring and badges, within the current look (DEC-039) and motion system (DEC-055).
- How the first-breath minute guides the breath (text, a circle that grows and shrinks, or both).
- The engine change needed to add the first-breath Suggestion to a plan.

### Needs Ren
- The surprise badge pool: names, one-line descriptions and the conditions (about 8 to start).
- The words of the first-breath minute.
- Badge names for "Hello, Bestie", "That's me", the Full day and Big day ladders and the hours milestones, and
  the names of the three grades (Light, Full, Big), if she wants different ones.

## Steps 2 to 4: what their own designs must settle

- **Step 2:** the location check for a snap (proposed: the browser's location at the moment of the snap,
  compared with the place's stored coordinates, within about 200 m; her coordinates are never stored, only
  yes or no). The rarity rules. Who makes sets (proposed: Ren, in Admin). How a Member's public profile is
  reached inside the app. Whether there is a map.
- **Step 3:** the matching method and how many Members an area needs before Bestie suggests Circles; what a Circle
  sees of each other day to day; whether there is chat; leaving a Circle; what happens when a Circle drops
  below 3. Use what the Circles trial taught.
- **Step 4:** the weekly scoring, ties, and the minimum activity in an area before a spotlight is shown.
