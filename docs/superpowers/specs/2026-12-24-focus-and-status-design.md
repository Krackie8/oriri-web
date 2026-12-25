# Focus and Status: she chooses her Pillars, and Status rewards the path she takes

Date: 2026-12-24. Status: reviewed by two independent experts, updated, and **approved by
Khairul on 2026-12-24**. The Catalogue additions are approved separately. Nothing is built.
Engine version when built: `bestie-11`.

## Why

Khairul and Ren want better recommendations and a simpler Check-in. Today step 2 asks "What do you want from today?"
(Recharge, Focus, Glow, Connect, Unwind) and Bestie then tries to cover all four Pillars. Two problems:

- **Her answer is mostly lost.** She can tick several goals, but only one reaches Bestie (`toServerCheckIn`: Connect if
  ticked, else the first). It only nudges the ranking.
- **She gets things she did not ask for.** Someone who wants a meal out also gets a stretch and a podcast, which
  use up her time and budget.

Khairul's example: she picks Meal, AED 200 and 1 hour, and Bestie recommends somewhere to eat that suits.

The second aim is identity. If she chooses her Pillars, her Profile shows who she is becoming: a master of one, or an
all-rounder. Status should make both feel worth reaching.

**It works if** she feels "I asked for this, and I got it".
**It fails if** the Check-in takes longer, a Pillar she did not pick appears, or a Pillar she picked goes missing
with no explanation.

## Decided by Khairul (2026-12-24)

1. Replace the goals question with the four Pillars. She picks 1 to 4.
2. Bestie recommends only for the Pillars she picked, within her time and budget.
3. One Pillar picked: up to 3 choices, and she chooses one. Two or more: one card for each Pillar that fits.
4. A lopsided chart is a path, not a problem. No nagging towards balance.
5. Every Pillar she picks is saved with the Check-in.
6. Status is made fair to specialists.
7. Meet up means time with anyone who matters to her (friend, colleague, family, community). It need not be an event or a group.
8. Massage and sauna are not Move. They are self-pampering.
9. Mindset is renamed **Me Time** (with Ren, 2026-12-24) and takes in massage, spa, sauna and the like. The rule: things she does
   mostly on her own, for her own wellness, such as a podcast, a book, a massage or a spa visit.

Everything below that is not in this list is a proposal.

## Pillar names and what they cover

Me Time and Meet are decided.

| Today | New name | Covers | Tile line |
|---|---|---|---|
| Move | Move | Activity: a walk, a stretch, a class | A walk, a stretch or a class |
| Meal | Meal | Something to eat or drink | Something good to eat or drink |
| Mindset | **Me Time** | What she does mostly on her own, for herself: a podcast, a book, a journal, a massage, a spa visit | A podcast, a book or a massage |
| Meet up | **Meet** | Time with someone, in person or on a call | Coffee with a friend or call a loved one |

- Where this document still says Mindset or Meet up, read Me Time and Meet. Stored keys (`mindset`, `meet_up`) stay, so no history changes.
- Massage, sauna, sound bath and spa afternoon move to Me Time. No Member has completed one, so no points change.
- A Me Time activity done at a place earns points with a tick. Journals, podcasts and reads still need a written thought.
- "Listen to a podcast with a friend" counts for Meet only, since Me Time is mostly alone. (Proposal.)
- Status names stay ("Calm Mind", "Mindful Mover").
- The new name must appear everywhere a Member sees the old one: Check-in, day cards, Profile chart, shared card, badges, Journal, home page,
  morning lines, Admin and `GLOSSARY.md`.
- New everyday Meets and free parks: see `2026-12-24-catalogue-additions.md`.

## What she sees

### Step 2 of the Check-in

- Label: "Your focus". Title: **"What would you like to focus on today?"**
- Line: "Pick one for a few choices, or more for one of each."
- Four tiles, 2 x 2, multi-select, nothing preselected:

| Tile | Line |
|---|---|
| Move | A walk, a stretch or a class |
| Meal | Something good to eat or drink |
| Me Time | A podcast, a book or a massage |
| Meet | Coffee with a friend or call a loved one |

- Still four steps. Goals are gone from the screen, not moved elsewhere.
- Copy that contradicts a focus changes:
  - Steady energy: "Balanced, a bit of everything" becomes "Balanced, an easy pace".
  - The half-day tile: "Time for all four" becomes "Room to linger".
  - The time step's note names only the Pillars she picked.

### Her day, one Pillar picked

```
Bestie's pick for Meal
Bestie's pick is first. Two more below if you'd rather.

[ Healthy grain or poke bowl              ]   <- the full card, as today
[ why · minutes · cost · Places near you  ]

Or choose one of these
[ Fresh juice or iced matcha       Choose ]
[ Mezze plate, at home             Choose ]
[ None of these today                     ]
```

- The top pick is already her plan. She can tick it without choosing anything.
- "Choose" swaps places: that one becomes her plan and the previous one goes into the list. She can go back and forth.
- Only the chosen one counts towards time, cost, points and the ring.
- The line under the heading matches how many there are (two more, one more, or no line).
- The list goes once she ticks. Undoing the tick brings it back.
- It looks like today's Swap panel, already open, so one pattern serves both. Swap itself is hidden here.
- "None of these today" replaces Skip and ends that Pillar for the day.
- When one fits, at least one of the three is free. After two hard Move days in a row, at least one is gentle.

### Her day, two or more Pillars picked

- One card for each Pillar, with Swap, as today.
- Each Pillar gets its own card. An activity that covers two picked Pillars is used only when separate cards do not fit.
  With Meet picked alone, shared activities such as "Lunch with a colleague" are offered as usual.

### When something does not fit

- One Pillar picked and nothing fits, so there is no plan: "Move needs at least 10 minutes. Add a little time, or pick something else."
- Some of several do not fit: "Your 15 minutes went to Move and Mindset. The rest can wait for a longer day."
- She set a budget, and the Pillar has place activities but none fits near her: "Nothing nearby fits your time and
  budget, so here is one for home."

### Leftover copy

- "All 1 done" becomes "Done for today."
- The "learns you" card's "wanting to..." line becomes "with Meal as your focus".

## Bestie's rules (Members, on the server)

1. **Only what she picked.** An item is offered only if every Pillar it covers is picked. The rule reads the item's Pillars, not its kind.
2. **One exception: Meet up picked alone.** Many Meet up items also cover another Pillar (a walk with a friend is Move). These are allowed, shown and filed as Meet up. She earns points in both Pillars, as now.
3. **Every picked Pillar gets a turn.** Bestie holds back enough time for the shortest light item of each picked Pillar still to
   come, in pick-me-ups as well as full days. Light items are free, so no money needs holding back. The Pillar she tapped first goes first.
4. **Any light item may fill a picked Pillar** when nothing fuller fits. Without this, light items would vanish on normal days,
   because today they get in only by matching her goal.
5. **An empty plan is allowed**, with the line above. Bestie never forces in a Pillar she did not pick, and never offers a second
   reach-out on a day she has done one.
6. **Pick-me-up threshold** counts only the Pillars she picked, not all four.
7. **Ranking** drops the goal lift, and an unpicked Pillar never makes an item rank higher. The rest stays: rest days, heat, taste (with Consent),
   how often seen, effort against energy, then the fuller and dearer item first within her budget.
8. **"Why" lines** drop the goal sentence. In its place: "You asked for Meal, and this fits your hour."
9. **New-for-you** and the weakest-Pillar lean work only inside the Pillars she picked. A choice she passed over is not "already shown".
10. **Swap** offers items that cover every picked Pillar the old card filled, and none that another card covers. (Otherwise she could hold
    two Meal cards and be refused the second tick.)
11. **Choosing is its own action, not a swap.** The three choices are stored with the plan at Check-in, with their order and places.
    - Choosing carries no taste penalty. A real Swap still does.
    - The time gate counts from the Check-in for all three, so choosing late never makes her wait again.
    - A top pick she passed over rests for 7 days. Other unchosen options stay away for 7 days. Otherwise the same card would lead every day.
12. ADR 0004 is unchanged: money never affects what is chosen, and venues stay nearest first with no prices or hours.

Known limit: an activity she was shown rests for 7 days, and only six Meets stand alone, so someone who picks Meet every day sees each about once a week
(the replay of 24 December: 20 to 42% of cards came back within 7 days with all four picked daily, 0 to 2% with a changing pair). More Meets fix it.

Known limit: with 3 or 4 Pillars picked, after she has already reached out to someone that day, about 1 plan in 10 leaves out a Pillar
that a cleverer mix could have fitted. She keeps her first pick and sees the line saying so. On an ordinary day this does not happen.

Known limit: travel both ways counts in her time. In 1 hour a bowl or a juice can fit; a 60-minute brunch usually cannot.

## Visitors

The same question and the same one-Pillar choices, in the browser planner, so the app behaves the same before and
after Joining.

- One card for each picked Pillar. The extra visitor-only cards on long days (recovery, snack, treat, gentle) and the "Rest" card go.
- Visitors see a Meet up today only with half a day and Connect ticked. Add two already in the Catalogue: "Message a friend you
  haven't seen in a while" and "Tea with a friend, at home or on a call". Visitors' massage, sauna, sound bath and spa options move to Me Time too.
- A visitor with answers saved earlier that day keeps her plan: old answers count as Move, Meal and Mindset, plus Meet up if she ticked Connect.
- Visitors' picks are still not recorded (ADR 0003).

## Status

Tiers come from total Levels across the four Pillars: Glowing 9, Radiant 18, Iconic 28. A Member who maxes one Pillar and
touches nothing else totals 13, so she stays Glowing for ever.

**New rule:** she reaches a tier by whichever route comes first.

| Tier | All-round route (as now) | One-Pillar route | Two-Pillar route |
|---|---|---|---|
| Glowing | 9 Levels in total | Level 4 | |
| Radiant | 18 | Level 8 | both at Level 6 |
| Iconic | 28 | Level 10 | both at Level 8 |

Normal activities needed, spread evenly across the Pillars she grows (calculated from the real Level table; every Level combination
was checked, and none gives a lower tier than today):

| She grows | Glowing now | new | Radiant now | new | Iconic now | new |
|---|---|---|---|---|---|---|
| One Pillar | 45 | 16 | never | 100 | never | 190 |
| Two | 31 | 31 | 200 | 90 | never | 200 |
| Three | 23 | 23 | 134 | 134 | 420 | 299 |
| All four | 29 | 29 | 110 | 110 | 280 | 280 |

- Her Profile shows her nearest route: "Next: Radiant. Reach Level 8 in Meal, 2 Levels to go."
- The Profile also says that Mindset earns points when she writes a thought.
- Shapes, names, points and Levels do not change. No tier can go down.
- Bestie never tells her to balance her chart, and never suggests that one path is better.

## Data and release

- `bestie.check_ins` gets `focus bestie.pillar[]`, null for old rows, otherwise 1 to 4 distinct Pillars. `goal` stays for
  history and is null on new Check-ins. Catalogue `goals` stay in the data, unused by the engine for new Check-ins.
- A request without `focus` (a phone with the old app still open) is planned by the old rules and keeps the label `bestie-10`, including its swaps.
- **Release order:** migration, then `make-server` from the branch, then `admin` (it shares the tier rules), then merge. Merging
  deploys the web app to staging by itself, so it must come last. Staging shares the live database.
- Ten morning lines are tagged by goal and would go silent: remove the tag. Lines tagged by Pillar match her *weakest* Pillar today, which nags her
  towards balance. They will match a Pillar from her last focus.
- The privacy page says what a Check-in keeps. It must name the Pillars she picks.
- Analytics: `plan_inputs_done` sends `focus` in place of `goals`.
- ADR 0003 names the goal as recorded: update it. `GLOSSARY.md`: add Focus; correct Day plan ("the four Suggestions"), Bestie, Light version and Tier.
- Public copy that promises all four Pillars is checked line by line (home page, showcase, `seo.json`).

## Not in this work

- Anything paid, any brand segment, any ad. The privacy page promises "We do not sell your data or use it for
  advertising", and that stands.
- Run clubs that know their days (see the Catalogue additions).
- Remembering her focus from day to day, or suggesting one.
- Planning more than one activity for the same Pillar.
- Skipping the budget question for Mindset or Meet up alone. All of those are free today, so it would shorten the Check-in, but
  Ren's new Meet ups may cost money. Worth revisiting.

## Approaches considered

| Approach | Trade-off |
|---|---|
| **A. Pillars replace goals (chosen)** | Simplest for her, and her answer decides the plan. Loses the mood signal goals gave; energy covers most of it. |
| B. Keep goals and add Pillars | More for Bestie to go on, but a fifth question, against "simpler". |
| C. Keep goals and send all of them | Small fix, but she still gets Pillars she did not ask for. |

For one Pillar: **up to 3 choices (chosen)** over a single card, which felt thin.

## How we will know

Member numbers are small (15 Members, 5 checked in during the last 14 days), so numbers cannot prove this.

- **Before release:** empty Pillars are found by the tests below, not by Members.
- **After release:** Ren watches three women check in, and asks each: "Did you get what you asked for?"
- **Two weeks on:** read each Member's days one by one, leaving out Khairul and Ren.
- **Change course if** two of the three women hesitate at the question, or a Pillar someone picked is often missing.

## Testing

- Every mix of the 15 Pillar combinations, 3 energies, and a spread of times and budgets: no unpicked Pillar
  appears except when Meet up is picked alone, a picked Pillar is empty only when nothing at all fits, and time and budget are never exceeded.
- A replay of real Check-ins to compare repeats against `bestie-10`, including someone who picks the same single Pillar every day.
- Choosing back and forth, choosing late, and undoing a tick. Choosing leaves no learning penalty. Swapping still does.
- Requests without focus still match the `bestie-10` fingerprints exactly.
- Two open cards never cover the same Pillar.
- Tier: no combination of Levels gives a lower tier than today.
- Release: the old app against the new server.

## Expert reviews (2026-12-24)

Two independent reviews, product and engineering. Both said go, with changes. Taken: the open choices panel, choosing as its own
action, the time-gate fix, separate cards per Pillar, empty plans, resting passed-over picks, routes for pairs, the visible next tier, tile wording,
the morning-line fix and the release order. Not taken now: skipping the budget question (above).

## Decided while building (2026-12-24)

Claude's calls during the build. Each can be changed.

| Decision | Why | If it is wrong |
|---|---|---|
| Time for a later Pillar is held for something rested, with its cost when only a paid one is left; a shared activity may stand in when a Pillar would be empty | Every Pillar she picks gets a turn, without a repeat | Slightly shorter first cards |
| Accept the limit with 3 or 4 Pillars after a reach-out | An exact search is not worth it at this size | A thinner plan now and then |
| Cards show in the order Move, Meal, Me Time, Meet, for the old app too | They were alphabetical by accident | One line to put back |
| A small, light card keeps its gentle line, without "You asked for..." | The line it replaces was never on those cards | One line of copy |
| The first breath does not count as Me Time when she swaps | It would block every Me Time swap | Nothing seen |
| After she chooses or swaps: "Your pick for Meal", and no line under it | "Bestie's pick is first" would be untrue | Two strings |
| The pick was removed from the Catalogue: "Choose one for Meal", "These still fit your day", no "None of these today" | There is no open card to skip | Three strings |
| The other choices show only their time | The same reason appeared three times on one screen | One line to put back |
| Visitors also get "Coffee with a friend" and "Call someone in your family" | Meet had one card beside other Pillars | Two options to remove |
| "Gentle after two hard Move days" is for Members only | A visitor has no history | Nothing seen |
| A visitor's swapped card from the old app may be lost on release day | The visitor planner is replaced | One lost swap |
| Ren's morning line "join a Meet up" stays until Ren says | It is signed by Ren and means an event | One word |
| The Catalogue migration runs last, early in the morning, after checking for that day's podcast-with-a-friend ticks and for the seven slugs | Parks need the map credit live first | One Member misses one thought's points |
| An old tab that sends a thought for a massage gets an error | Its points are already paid | Nothing lost |

Left for later: a count check and a repeatable test for the rollback; a finished card whose activity is removed the same day drops out of a swap's
time and budget; a visitor who sends the same answers again loses a chosen card's tick; her list of swapped-out cards has no date; the "free" choice is
judged at the cheapest place, while the card shows the nearest; splitting `bestie.ts` and `DayScreen.tsx`; old names in code comments.

## Changed after the screens (Khairul, 2026-12-25)

This section wins wherever it differs from the text above.

1. **A one-Pillar day shows up to three recommendations, and she can do any or all of them.** Nothing asks her to choose one.

   ```
   Meal ideas for today
   Do one, two or all three. Each fits your time on its own.

   Bestie's pick
   [ card ]
   Other recommendations
   [ card ]
   [ card ]
   ```

2. **Up to three, not always three.** Another recommendation is shown only when it is fresh: not resting and not lately passed over. Bestie never
   adds a repeat to reach three. Bestie's pick itself may repeat when nothing fresh fits.
   What she was shown and did not do stays away for 7 days.
3. **One tick completes the day.** The others stay, can be ticked later, and add their minutes to the ring's grade.
4. **Every tick is accepted.** A second Meal at the same mealtime, or a second reach-out in a day, is saved but earns no points, and she is not told.
5. **A tick earns the points for every Me Time activity.** The written thought is optional and is for her Journal. (Replaces that part of DEC-052.)
6. **She is not told about points when she does something**, and nothing explains how to earn them. The Profile shows Levels and progress bars, without point counts.
7. All new wording went through ux-copy and humanizer; the exact lines are in Task 13 of the plan.
