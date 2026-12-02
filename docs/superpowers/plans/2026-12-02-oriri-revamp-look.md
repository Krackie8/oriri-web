# Oriri revamp look: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restyle www.oriri.me in Ren's new look (warm cream, rich brown, sage for "done", sentence-case Georgia headings) and restructure the Check-in and the Day plan header, without changing how Bestie works.

**Architecture:** Most of the look comes from retuning the existing `wb-*` tokens in `wellness.css` and the shared kit in `bestie/kit.tsx`, so every screen changes at once. Three screens then get structural changes: the Check-in becomes four one-question steps, the Day plan's week strip becomes the Journal date with a sticky footer, and Home's hero becomes a rounded photo card. New behaviour lives in small pure modules with Vitest tests, next to the screen that uses them, following the repo's `*View.ts` pattern.

**Tech Stack:** React 18, React Router, Tailwind CSS 4 (`@theme inline` tokens), Vitest 3, lucide-react icons.

**Spec:** `design/oriri-revamp-preview.html`, approved by Khairul on 2026-12-02. Ren's source files are `oriri-plan-my-day-prototype.html` and `oriri-plan-my-day-ux-spec.html`, in Khairul's OneDrive folder `01. Projects/03. Oriri`. Where they disagree, the preview wins. Decisions approved on 2026-12-02:
- Keep every Bestie feature: Pillars, Proof, Levels, Status and follow-through links.
- The Home banner is not Ren's portrait.
- Budget keeps its four chips plus a typed amount.
- The Day plan uses the **Journal date**: the day name on one line and the date on the next, never "Wednesday, 2 December" on one line.

## Global Constraints

- **Bestie is untouched.** Do not change `bestie/engine.ts`, `bestie/serverPlan.ts`, `functionClient/**`, `supabase/**`, the `picks`/`venues` data, analytics event names or properties, or any route path.
- **Inputs sent to Bestie stay `PlanInputs` = `{ energy, goals, minutes, budget, area }`.** No new inputs. No "part of day" and no "Surprise me".
- **Palette values** (use these exact hex values):

  | Use | Hex |
  |---|---|
  | Canvas | `#F6F1EA` |
  | Card | `#FFFDF9` |
  | Line | `#E7DDCF` |
  | Tile line | `#DCD1C2` |
  | Ink | `#342E28` |
  | Muted text | `#6B5E52` |
  | Label text | `#7A6655` |
  | Primary brown | `#6B3F26` |
  | Selected fill | `#EFE6DA` |
  | Sage, for done states | `#8B9C7A` |
  | Sage deep | `#5C6B52` |
  | Learning card fill | `#EAEFE4` |
  | Learning card text | `#3F4B37` |

- **Type:**
  - Headings and suggestion titles: `Georgia, "Times New Roman", serif`, weight 400, sentence case, no letter-spacing, never uppercase.
  - Body: the existing Figtree.
  - The Bodoni Moda wordmark font, the Gochi Hand font and the Red Hat Display font are no longer used on Wellness pages. The loader's Bodoni "O" stays.
- **Sizes:** minimum text is 14px. The one exception is uppercase eyebrow labels, which are 12px with `tracking-[0.14em]`.
- **Contrast:** every text colour on Canvas or Card is at least 4.5:1.
- **Shapes:**
  - Cards: radius 18px, 1px Line border.
  - Tiles: radius 20px.
  - Buttons and chips: full pill.
  - Selected tile or chip: Selected fill, a 1px Primary border and a 1px inset Primary ring.
  - No shadows or gradients anywhere else.
- **Buttons:** sentence case, never uppercase. Existing button wording is kept unless a task changes it.
- **Done states are sage:** ticked circles, progress meters, Tracker rings, "How did it feel?" chips once chosen, and switches that are on.
- **Copy:** existing copy is unchanged except where a task gives new exact text. Keep all the existing writing rules: no italics, and no "please", "just" or "simply".
- **Phone layout:** the 390–430px `Screen` column. Every screen works at 375px wide.
- **Branch:** `feat/revamp-look`, cut from `main` (not from `feat/morning-push-nudge`). Release to staging first. The merge to www waits for Khairul's yes.

## Review Focus

1. **Free-trial visitor on another day.** The Journal date on a day other than today must still show `dayCopy(false).lockedTitle`/`lockedBody` and the waitlist link, not the member copy. Test in Task 4.
2. **"Check in again" (`?again`) and the returning-member gate.** The multi-step Check-in must still send a Member who already has a plan today back to her day. With `?again`, Back on step 1 must go to `/plan/day`, not `/`. Test in Task 3.
3. **Typed budget edge values.** `0` means Free. More than 5 digits is cut to 5. An empty box with no chip blocks Continue. Picking a chip clears the box, and typing clears the chip. Test in Task 3.
4. **Keyboard and screen-reader use of the steps.** On each step change, focus moves to the step's heading. Tiles keep `role="radio"`/`"checkbox"` with `aria-checked`. Test in Task 3 (pure focus target) and in the browser check.
5. **The sticky Day footer.** It must not hide the last plan card or the bottom tab bar, and it must clear the iOS home indicator. Test in Task 5 (spacer height) and in the browser check at 375×812.

---

### Task 1: Tokens, fonts and type rules

**Files:**
- Modify: `src/styles/wellness.css` (the `@theme inline` block, the `.wb-root h1/h2/h3` rule and the header comment)
- Modify: `src/styles/index.css:2-5`: remove the Red Hat Display and Gochi Hand imports. Keep Figtree, and keep Bodoni Moda because the loader uses it.
- Create: `src/app/wellness/design/palette.ts`
- Test: `src/app/wellness/design/palette.test.ts`

**Interfaces:**
- Produces:
  - `PALETTE`, a record of the hex values in Global Constraints, keyed `canvas, card, line, tileLine, ink, muted, label, brown, selected, sage, sageDeep, mist, mistInk`.
  - `contrast(a: string, b: string): number`, the WCAG relative-luminance ratio.
  - Tailwind tokens: the existing names keep working with new values, and two new names are added:
    - `wb-paper` → canvas
    - `wb-shell` → card
    - `wb-stone` and `wb-gold-soft` → selected
    - `wb-sand` → line
    - `wb-taupe` → label
    - `wb-soft` → muted
    - `wb-ink` → ink
    - `wb-plum` and `wb-sage-deep` → brown
    - `wb-gold` → `#C9BBA9`, for hairlines only
    - `wb-sage` → sage
    - `wb-sage-mist` → mist
    - new `wb-mist-ink` → mistInk
    - new `wb-tile` → tileLine
  - `--font-wb-serif` becomes the Georgia stack.

- [ ] **Step 1: Write the failing test** `palette.test.ts`:
  - `contrast(PALETTE.ink, PALETTE.canvas) >= 4.5`.
  - Each of `muted`, `label`, `brown` and `mistInk` has contrast ≥ 4.5 against `canvas` and against `card`, except `mistInk`, which is checked against `mist`.
  - `contrast('#FFFDF9', PALETTE.brown) >= 4.5` (button text).
  - `contrast('#000000', '#FFFFFF')` rounds to `21`.
  - Reading `src/styles/wellness.css` as text (`fs.readFileSync`) contains `--color-wb-plum: #6B3F26;`, `--color-wb-paper: #F6F1EA;` and `--color-wb-sage: #8B9C7A;`, and does not contain `text-transform: uppercase` inside the `.wb-root h1` rule.
- [ ] **Step 2:** Run `npx vitest run src/app/wellness/design/palette.test.ts`. Expected: FAIL, because the module is missing.
- [ ] **Step 3:** Implement `palette.ts` (`PALETTE`, `contrast`).
- [ ] **Step 4:** Update the tokens in `wellness.css` with the values listed under Produces.
- [ ] **Step 5:** Change the heading rule to weight 400, `letter-spacing: 0` and `text-transform: none`, with line-height 1.12.
- [ ] **Step 6:** Rewrite the file's header comment to "Ren's direction, 2026-12-02".
- [ ] **Step 7:** Change the `::selection` background to `#EFE6DA`.
- [ ] **Step 8:** Update the `.oriri-loader` colour to `#6B3F26`.
- [ ] **Step 9:** Run the test. Expected: PASS. Then run `npm test`. Expected: all pass. Some text snapshots may name old classes; fix only assertions about colour or class names, never assertions about copy.
- [ ] **Step 10:** Commit: `Revamp look: tokens, Georgia headings, contrast-checked palette`.

### Task 2: Shared kit in the new look

**Files:**
- Modify: `src/app/wellness/bestie/kit.tsx` (`btnClass`, `Chip`, `Card`, `Eyebrow`, `GoldRule`, `StepHeader`)
- Modify: `src/app/wellness/components/ui.tsx` (`Eyebrow`)
- Create in `kit.tsx`: `Tile`, `ProgressBars`, `FooterBar`
- Test: `src/app/wellness/bestie/kitClasses.test.ts`

**Interfaces:**
- Consumes: the tokens from Task 1.
- Produces:
  - `btnClass(tone, size)`: same signature. Drop `uppercase tracking-[0.12em]`. Text is 15px. `plum` = `bg-wb-plum text-wb-shell hover:bg-[#5A3420]`. `outline` = `border border-[#CDBFAE] text-wb-ink`. `gold` becomes an alias of `outline`.
  - `selectedClass = 'border-wb-plum bg-wb-stone shadow-[inset_0_0_0_1px_#6B3F26]'`, exported and used by both `Chip` and `Tile`.
  - `Chip`: same props. Height `h-11`, 14px, unselected `border-wb-tile bg-wb-shell text-wb-ink`, and `selectedClass` when selected (no longer a solid plum fill).
  - `Tile({ title, sub, selected, onClick, role = 'radio', wide = false, className })`: a button with `rounded-[20px] border px-[18px] py-4 text-left`, title 16px medium, sub 14px `text-wb-soft`, and `wide` → `col-span-2`.
  - `Card`: `rounded-[18px] border border-wb-sand bg-wb-shell`.
  - `Eyebrow`: 12px, `tracking-[0.14em] uppercase text-wb-taupe`, not `font-medium`.
  - `GoldRule`: kept as an export, but renders `null`. Ren's look has no decorative rule, and keeping the export avoids touching every caller.
  - `ProgressBars({ total, done })`: segments `h-[3px] rounded-full`, filled `bg-wb-plum`, empty `bg-[#DCD2C5]`, `aria-hidden`.
  - `StepHeader`: same props. Renders `ProgressBars` instead of its own bars, and the title as a 30px Georgia `h1`.
  - `FooterBar({ status, children })`: a `sticky bottom-0` bar with `border-t border-wb-sand bg-wb-paper px-5 pt-3 pb-[max(16px,env(safe-area-inset-bottom))]`. It contains a `p` with `aria-live="polite"` (14px `text-wb-soft`), then a `flex gap-2.5` row of `children`.

- [ ] **Step 1: Write the failing test** `kitClasses.test.ts`:
  - `btnClass('plum','lg')` does not contain `uppercase`, and does contain `bg-wb-plum`.
  - `btnClass('gold','md') === btnClass('outline','md')`.
  - `selectedClass` contains `shadow-[inset_0_0_0_1px_#6B3F26]`.
- [ ] **Step 2:** Run `npx vitest run src/app/wellness/bestie/kitClasses.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement the kit changes listed under Produces.
- [ ] **Step 4:** Run the test. Expected: PASS. Then run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit: `Revamp look: kit (buttons, chips, tiles, cards, footer bar)`.

### Task 3: Check-in in four steps

**Files:**
- Create: `src/app/wellness/bestie/checkinFlow.ts`
- Test: `src/app/wellness/bestie/checkinFlow.test.ts`
- Modify: `src/app/wellness/bestie/InputScreen.tsx`. Keep the gate, `again`, the `submit` logic, `track('plan_inputs_done', …)`, `saveInputs` and error handling exactly as they are. Only the render changes.

**Interfaces:**
- Consumes: `Tile`, `Chip`, `ProgressBars` and `FooterBar` from Task 2; `PlanInputs`, `ENERGIES`, `GOALS` and `TIME_CHIPS` from `engine.ts`; `LOCALE` from `config.ts`.
- Produces:
  - `type CheckinStep = 0 | 1 | 2 | 3`.
  - `canContinue(step: CheckinStep, v: Draft): boolean`, where `Draft = Omit<PlanInputs,'budget'> & { budget: number | null }`.
  - `statusLine(step: CheckinStep, v: Draft): string`.
  - `backTarget(step: CheckinStep, again: boolean): 'prev' | '/' | '/plan/day'`.
  - `parseBudget(raw: string): number | null`.
  - `filterAreas(q: string, areas: readonly string[]): string[]`.
  - `ENERGY_SUB: Record<Energy,string>` and `GOAL_SUB: Record<Goal,string>`, with the exact text below.

Exact text:
- `ENERGY_SUB`: Low "Slow and restorative", Steady "Balanced, a bit of everything", High "Ready to build and push".
- `GOAL_SUB`: Recharge "Rest and reset", Focus "A deep work block", Glow "Skin and self-care", Connect "People and time out", Unwind "An easy evening".
- Step titles:
  - 0: "How's your energy?", sub "This sets the tone of your plan."
  - 1: "What do you want from today?", sub "Pick at least one."
  - 2: "How much time do you have?", sub "Bestie fits your picks inside it. Do them in any order."
  - 3: "Budget and area", sub "Where will you be today?"
- Eyebrows: step 0 is today's date as "Wed 2 Dec · Check-in" (`en-GB`, `Asia/Dubai`). Steps 1–3 are "Your goals", "Your time" and "Last step".
- Missing-input status lines:
  - 0: "Pick your energy to begin."
  - 1: "Pick at least one goal."
  - 2: "Choose how long you have."
  - 3: "Pick a budget and an area."
- Once a step is complete, its status line is the answers so far joined by " · ", for example "Steady energy · Recharge · 2 hrs · AED 180 · JLT". Budget 0 is shown as "Free" (use `money()` from `config.ts`).
- The note on step 2 reads "Bestie fits your Move, Meal, Mindset and Meet up picks into {time}.", where `{time}` uses the existing `describeTime`.
- The budget box is labelled "Or type your budget", with a fixed "AED" prefix inside the field.
- An area search with no matches shows "No areas match. Try another search, or pick Somewhere else."
- The button reads "Continue" on steps 0–2 and "Curate my day" on step 3.

Behaviour notes:
- Steps live in component state. The URL does not change.
- On a step change, move focus to the step's `h1` (`tabIndex={-1}`, `ref.focus()`) and scroll to the top.
- Area becomes a search field with filtered chips, replacing the `<select>`. "Somewhere else" always stays in the list.

- [ ] **Step 1: Write the failing tests** `checkinFlow.test.ts`:
  - `canContinue(0, {...d, energy: undefined})` is false; with energy `'Steady'` it is true.
  - `canContinue(1, {...d, goals: []})` is false.
  - `canContinue(2, {...d, minutes: 0})` is false; with `minutes: 120` it is true.
  - `canContinue(3, {...d, budget: null, area: 'JLT'})` is false; with `budget: 0` it is true; with `area: ''` it is false.
  - `parseBudget('')` is `null`, `parseBudget('0')` is `0`, `parseBudget('18a0')` is `180`, and `parseBudget('1234567')` is `12345`.
  - `statusLine(3, {energy:'Steady', goals:['Recharge'], minutes:120, budget:0, area:'JLT'})` is `'Steady energy · Recharge · 2 hrs · Free · JLT'`.
  - `statusLine(1, {...d, goals: []})` is `'Pick at least one goal.'`.
  - `backTarget(0, false)` is `'/'`, `backTarget(0, true)` is `'/plan/day'`, and `backTarget(2, true)` is `'prev'`.
  - `filterAreas('marina', AREAS)` includes `'Dubai Marina'` and `'Somewhere else'`.
  - `filterAreas('zzz', AREAS)` is `['Somewhere else']`.
- [ ] **Step 2:** Run `npx vitest run src/app/wellness/bestie/checkinFlow.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement `checkinFlow.ts`.
- [ ] **Step 4:** Run the test. Expected: PASS.
- [ ] **Step 5:** Rebuild the `InputScreen` render on these pieces:
  - The header: back arrow, the wordmark and an "{n} of 4" count.
  - `ProgressBars total={4} done={stepsComplete}`.
  - One step per screen: energy as stacked `Tile`s; goals as a two-column `Tile` grid with Unwind `wide`; time as a 2×2 `Tile` grid plus the existing "Or exact minutes" field; and the budget chips, budget box and area search.
  - A `FooterBar` with `statusLine` and the primary button.

  The draft keeps `budget: null` until the user picks a chip or types an amount. Submit passes `budget!`.
- [ ] **Step 6:** Run `npm test`. Expected: PASS. `returning.test.ts` and the gate tests must be unchanged and still passing.
- [ ] **Step 7:** Commit: `Revamp look: Check-in as four steps with typed budget and area search`.

### Task 4: Journal date on the Day plan

**Files:**
- Create: `src/app/wellness/bestie/journalDay.ts`
- Test: `src/app/wellness/bestie/journalDay.test.ts`
- Modify: `src/app/wellness/bestie/tracker.ts`: add `doneOn(key: string): number | null`.
- Modify: `src/app/wellness/bestie/DayScreen.tsx`: replace the week-strip part of `PlannerHeader`.

**Interfaces:**
- Consumes: `dayCopy` (unchanged), `dayKey` from `tracker.ts`, and `Card` from Task 2.
- Produces:
  - `doneOn(key): number | null`: the number of ticked items in that day's log, or `null` if there is no log.
  - `weekOf(today: Date): Date[]`: Monday to Sunday.
  - `journalDay(today: Date, index: number, isMember: boolean, done: number | null): JournalDay`, where `JournalDay = { tag: string; dayName: string; dateLine: string; note: string; locked: boolean; lockedTitle?: string; lockedBody?: string; showWaitlist: boolean }`.

Exact text:
- `tag`:
  - "Today"
  - "Yesterday"
  - "Tomorrow"
  - "Earlier this week" for a past day before yesterday
  - "Later this week" for a future day after tomorrow
- `dayName` is the full weekday, e.g. "Wednesday". `dateLine` is the day and month, e.g. "2 December", with no year and no comma.
- The note for today is "{n} of 4 done today." It uses the live plan's done count and length, not a hard-coded 4.
- A past day with a log shows "{Day}: {n} of {total} done."
- A past day with no log shows "Nothing ticked on this device that day."
- A future day is `locked: true` with `lockedTitle`/`lockedBody`/`showWaitlist` taken from `dayCopy(isMember)`.

Render:
- A `Card`.
- A row with a 44px round "‹" button, the date block, and a 44px "›" button. Each button is disabled at its end of the week and has the aria-label "Previous day" or "Next day".
- The date block, centred:
  - the `tag` as an `Eyebrow`;
  - `dayName` in 28px Georgia, `text-wb-ink`, on its own line;
  - `dateLine` in 18px Georgia, `text-wb-soft`, on the next line.
- A seven-part strip: past days with ticks are `bg-wb-sage`, today is `bg-wb-plum`, other days are `bg-[#E4DACC]`, and the viewed day (when not today) gets a 1.5px ink ring.
- The note, or the locked card with the existing `WaitlistLink` when `showWaitlist`.
- The date block has `aria-live="polite"`.
- The greeting eyebrow above it drops the date, because the date now lives here.

- [ ] **Step 1: Write the failing tests** `journalDay.test.ts`. Use `today = new Date(2026, 11, 2)` (Wednesday).
  - `weekOf(today)[0].getDate()` is `30`.
  - `journalDay(today, 2, true, 1)` gives `{tag:'Today', dayName:'Wednesday', dateLine:'2 December'}`.
  - `journalDay(today, 3, false, null)` gives `locked:true`, `tag:'Tomorrow'`, `lockedTitle:'Thursday is for members'` and `showWaitlist:true`.
  - The same call with `isMember = true` gives `lockedTitle:'Thursday is coming'` and `showWaitlist:false`.
  - `journalDay(today, 1, true, null).note` is `'Nothing ticked on this device that day.'`.
  - `journalDay(today, 0, true, null).tag` is `'Earlier this week'`.
  - No result's `dateLine` contains a comma.
- [ ] **Step 2:** Run `npx vitest run src/app/wellness/bestie/journalDay.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement `journalDay.ts` and `doneOn`.
- [ ] **Step 4:** Run the test. Expected: PASS.
- [ ] **Step 5:** Replace the week strip in `PlannerHeader` with the Journal date. Keep the existing `track('trial_locked_day', { day })` on moving to a locked day.
- [ ] **Step 6:** Run `npm test`. Expected: PASS. `dayCopy.test.ts` must be unchanged and still passing.
- [ ] **Step 7:** Commit: `Revamp look: Journal date replaces the week strip`.

### Task 5: Day plan cards, sage done states and sticky footer

**Files:**
- Modify: `src/app/wellness/bestie/DayScreen.tsx`:
  - `PlanRow`
  - the totals card (around lines 281–292)
  - `Affirmation`
  - `Ring`/`Tracker`
  - `LearnsYou`
  - `StatusMoment`
  - the "Wrap up my day" button
  - the screen bottom
- Modify: `src/app/wellness/bestie/MorningCard.tsx` and `WeeklyRecap.tsx`: colours and type only.
- Create: `src/app/wellness/bestie/dayFooter.ts`
- Test: `src/app/wellness/bestie/dayFooter.test.ts`

**Interfaces:**
- Consumes: `FooterBar`, `Card` and `PillButton`/`PillLink` from Task 2, plus the existing `wrapUp`/`setWrapAsked` state.
- Produces:
  - `dayFooterStatus(done: number, total: number, wrapUp: boolean): string`.
  - `FOOTER_SPACER_PX = 132`: the bottom padding the scroll content needs so the last card clears `FooterBar` plus the tab bar.

Exact text for `dayFooterStatus`:
- `0` done: "Tick what you did. Bestie learns from your ticks."
- Some done: "{n} of {total} done. Bestie learns from your ticks."
- All done: "All {total} done. Wrap up your day when you're ready."
- When `wrapUp` is true: "What's still open comes first."

Changes (no logic changes):
- **Tick circle:**
  - 30px with a 1.5px `#C9BBA9` border and a 48px hit area via `before:-inset-[9px]`.
  - When done: `bg-wb-sage border-wb-sage` with a 10px `bg-wb-shell` centre dot instead of the `Check` icon.
  - The card's border turns `border-wb-sage` when done. Keep the `line-through` title.
- **Pillar label:** 12px eyebrow, with the Pillar icon in `text-wb-plum`.
- **Title:** 19px Georgia.
- **Follow-through link:** an outline pill, 36px high, 14px text, `border-wb-plum text-wb-plum`. Swap and Skip become underlined text buttons.
- **"How did it feel?" chips:** use `Chip` from Task 2, except a chosen one is `bg-wb-sage border-wb-sage text-wb-shell`.
- **Totals card:** the existing "{time} in total" and "{n}/{total} done", plus a 6px `bg-[#EEE6DA]` meter with a `bg-wb-sage` fill at `done/total`.
- **`Ring`:** track `#EEE6DA`, progress `#8B9C7A`.
- **`Affirmation`:** a `Card` with a 3px `border-l-wb-plum`, an `Eyebrow` "Today's affirmation", then 19px Georgia text. No hand font and no plum fill.
- **`LearnsYou`:** `bg-wb-sage-mist text-wb-mist-ink`, no border. The day badges are `bg-[#5C6B52] text-wb-shell` for the first and `border-[#B7C4A9]` for the rest.
- **Bottom of the screen:**
  - Replace the inline "Wrap up my day" button with a `FooterBar` whose status is `dayFooterStatus(...)`.
  - The buttons are an outline `PillLink` to the existing "Check in again"/"Edit" target with the same label as today, and a plum `PillButton` "Wrap up my day" that calls `setWrapAsked(true)`.
  - When `wrapUp` is already true, the plum button is hidden.
  - Add `style={{ paddingBottom: FOOTER_SPACER_PX }}` to the `Screen`.

- [ ] **Step 1: Write the failing test** `dayFooter.test.ts`:
  - The four status strings above, exactly.
  - `FOOTER_SPACER_PX >= 120`.
- [ ] **Step 2:** Run `npx vitest run src/app/wellness/bestie/dayFooter.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement `dayFooter.ts`.
- [ ] **Step 4:** Make the `DayScreen`/`MorningCard`/`WeeklyRecap` changes listed above.
- [ ] **Step 5:** Run `npm test`. Expected: PASS, including `stickyCta`, `proof`, `swapView`, `placeView` and `morningView`, all unchanged.
- [ ] **Step 6:** Commit: `Revamp look: Day plan cards, sage done states and sticky footer`.

### Task 6: Home, site header and footer

**Files:**
- Modify: `src/app/wellness/bestie/HomeScreen.tsx`: the hero, Ren's note, the favourites tabs, How it works, Coming up and the closing band.
- Modify: `src/app/wellness/bestie/PhoneShowcase.tsx`: **rebuild the phone's screen from scratch** (Khairul, 2026-12-02: today's version looks exactly like the InCharge app). See "PhoneShowcase rebuild" below. Keep the four callout texts and the component's export and props.
- Modify: `src/app/wellness/components/Chrome.tsx`: `Wordmark`, `SiteHeader`, `SiteFooter`, `CookieBanner`, `StickyCta`.
- Test: `src/app/wellness/design/legacyColours.test.ts`

**Interfaces:**
- Consumes: the kit from Task 2.
- Produces: `Wordmark`, with the same props, now rendered as "Wellness Bestie" in 17px Georgia over "BY ORIRI" in 10px with `tracking-[0.2em] text-wb-taupe`.

Changes:
- **Hero:**
  - Keep `HERO_PHOTO`, the existing studio photo, never Ren's portrait.
  - Render it as a `rounded-[24px]` photo, about 300px high, at the top of the column. The text sits below it on Canvas, not over the photo.
  - Below the photo: the `Eyebrow` "Wellness Bestie by Oriri"; the `h1` "Your day, curated by Bestie" on one line, with the existing `<br>` removed; the existing sub; the primary "Plan my day, free"; and the existing small line.
- **Ren's note:** a `Card` with Ren's 52px round photo, using the existing asset, on the left, and the quote in 17px Georgia.
- **Favourites tabs:** `Chip`s with `role="tab"` and the same handlers. Place rows become `Card`s.
- **How it works:** numbered `Card`s, each with a 34px round number (Primary border and Primary Georgia numeral).
- **PhoneShowcase rebuild:** the mini phone shows the new Day plan as it looks in `design/oriri-revamp-preview.html`, not the InCharge layout. Remove all of these:
  - the "TODAY" outline pill;
  - the row of weekday and date pills with a circled today;
  - the clock times on each row ("7:00 AM");
  - the coloured dots per Pillar;
  - the "+" button;
  - the three white ring tiles;
  - every shadow.

  Inside the phone, from top to bottom:
  - "Good morning, Layla" in Georgia, with "Steady energy · 2 hrs · AED 100" under it;
  - a small Journal date card: a "Today" eyebrow, the weekday name on one line and "day month" on the next, and the thin seven-part week line (past days sage, today brown);
  - four suggestion cards, Move, Meal, Mindset and Meet up, with the same titles as today ("Reformer Pilates", "Matcha & oats", "Tea for Two", "Stepsisters walk"). Each card has a sage ticked circle (the first two) or an empty circle, a 9–10px uppercase Pillar label with the duration instead of a clock time (e.g. "MOVE · 50 MIN"), and a Georgia title. Done titles are muted;
  - a slim summary row: "2 of 4 done", with a sage meter.

  The callouts keep their text and positions, but restyle them: `bg-wb-shell` with a 1px `border-wb-sand`, `text-wb-ink`, a 14px radius, and no shadow. The brown filled bubbles go. The section background becomes `bg-wb-stone`, not the mocha band. Colours come from tokens only. Decorative text inside the phone mock-up may go below 14px, because it is a picture of the app and not readable UI, so mark the phone `aria-hidden` and keep the callouts as the readable text. Update the file's header comment, which currently says "InCharge-style".
- **Floating "Plan my day, free" button (`StickyCta`):** remove the paper-coloured gradient band behind the button (`bg-gradient-to-t from-wb-paper via-wb-paper/90 to-transparent` and the `pt-6`). Today it shows as a white box with hard edges around the pill over photos and coloured sections. The wrapper becomes transparent and only positions the button, keeping the `fixed inset-x-0 bottom-0`, the side padding, the bottom safe-area padding and the hide/show transition. The pill itself stays solid brown. Add a test in `stickyCta.test.ts` (or a new `chromeClasses.test.ts`, if the class string is extracted into an exported `stickyCtaClass(hidden: boolean)`) asserting that the class string contains no `bg-` and no `from-` class.
- **Coming up:** each event gets a date tile: `bg-wb-stone rounded-[14px]`, weekday and month as 12px eyebrows, and the day number in 22px Georgia `text-wb-plum`.

- [ ] **Step 1: Write the failing test** `legacyColours.test.ts`:
  - Read every `*.tsx`/`*.ts` file under `src/app/wellness` and `src/app/components/BottomTabBar.tsx` (via `fs`, recursively).
  - Assert that none contains any of `#7D6D61`, `#B8A291`, `#FAF8F5`, `#2B2522`, `#6B5C51`, `#A38D7B`, `#5E524A` or `#DDD4CD`, case-insensitive.
  - Allow-list `profile/shareCard.ts` until Task 7.
- [ ] **Step 2:** Run `npx vitest run src/app/wellness/design/legacyColours.test.ts`. Expected: FAIL, listing the files that still have old colours.
- [ ] **Step 3:** Make the Home, PhoneShowcase and Chrome changes listed above.
- [ ] **Step 4:** Run the test. Expected: it fails only for files that Tasks 7–8 own.
- [ ] **Step 5:** Mark those files `it.todo` in a list named `REMAINING` inside the test, and delete each entry when its task lands.
- [ ] **Step 6:** Run `npm test`. Expected: PASS.
- [ ] **Step 7:** Commit: `Revamp look: Home, wordmark, header and footer`.

### Task 7: Profile

**Files:**
- Modify: `src/app/wellness/profile/MemberProfilePage.tsx`
- Modify: `src/app/wellness/profile/SpiderChart.tsx`
- Modify: `src/app/wellness/profile/Choices.tsx`, `ShareStatus.tsx` and `Invite.tsx`: style only.
- Modify: `src/app/wellness/reminders/Reminders.tsx`: the `ReminderSwitch` style only.
- Modify: `src/app/wellness/profile/shareCard.ts`: canvas colours in the new palette, and the title font to Georgia.
- Modify: `src/app/wellness/profile/progressView.ts`: add `levelBarPct`.
- Test: `src/app/wellness/profile/progressView.test.ts`, extending the existing file.

**Interfaces:**
- Consumes: the kit from Task 2 and `PALETTE` from Task 1.
- Produces: `levelBarPct(points: number, nextAt: number | null): number`.
  - `nextAt === null` → 100.
  - Otherwise `Math.round(100 * points / nextAt)`, clamped to 0–100.

Changes:
- **Status name:** the 30px Georgia `h1`.
- **Spider chart:** the "Now" fill is `rgba(139,156,122,.45)` with a `#8B9C7A` 1.5px stroke, the grid is `#E7DDCF`, and "30 days ago" stays as an ink dashed line. The legend swatches match.
- **Level rows:** become `Card`s, each with a 4px meter at `levelBarPct`.
- **Switches:** when on they are `bg-wb-sage`, when off `bg-[#DCD2C5]`. The knob is `bg-wb-shell`.
- **Copy:** all copy is unchanged.

- [ ] **Step 1: Write the failing tests:**
  - `levelBarPct(3, 5)` is `60`.
  - `levelBarPct(9, 5)` is `100`.
  - `levelBarPct(0, 5)` is `0`.
  - `levelBarPct(4, null)` is `100`.
- [ ] **Step 2:** Run `npx vitest run src/app/wellness/profile/progressView.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement `levelBarPct` and make the Profile changes listed above.
- [ ] **Step 4:** Remove `profile/shareCard.ts` from the `legacyColours` allow-list and remove the Profile files from `REMAINING`.
- [ ] **Step 5:** Run `npm test`. Expected: PASS.
- [ ] **Step 6:** Commit: `Revamp look: Profile, chart, Levels and switches`.

### Task 8: Remaining Wellness pages and the tab bar

**Files:**
- Modify: `src/app/components/BottomTabBar.tsx` (7 hard-coded colours)
- Modify: `src/app/wellness/WellnessSite.tsx`
- Modify: `src/app/wellness/join/JoinScreen.tsx`
- Modify: `src/app/wellness/bestie/MembershipScreen.tsx` and `OptionsScreen.tsx`
- Modify: `src/app/wellness/pages/*.tsx`: About, Bestie, GuestProfile, Podcast, Privacy, Shop.

**Interfaces:**
- Consumes: the kit from Task 2.
- Produces: nothing new.

Changes:
- **Tab bar:** `bg-wb-paper` with `border-t border-wb-sand`. The active tab is `text-wb-plum font-medium`; inactive tabs are `text-wb-soft`. Labels are 12px. Icon strokes stay at 1.4.
- **Other pages:** swap hard-coded colours for tokens and make sure headings use the Task 1 rule. No layout changes beyond what the kit already does.
- **Admin:** stays on its own blush accent. Check only that its pages still read correctly with the new tokens, and fix contrast regressions there only.

- [ ] **Step 1:** Clear `REMAINING` in `legacyColours.test.ts` and make the test strict.
- [ ] **Step 2:** Run `npx vitest run src/app/wellness/design/legacyColours.test.ts`. Expected: FAIL, listing these files.
- [ ] **Step 3:** Make the token swaps listed above.
- [ ] **Step 4:** Run `npm test`. Expected: PASS, with `legacyColours` strict and green.
- [ ] **Step 5:** Run `npm run build`. Expected: exit 0.
- [ ] **Step 6:** Commit: `Revamp look: tab bar, Join, Membership and site pages`.

### Task 9: Check in the browser, update the guidelines, release to staging

**Files:**
- Modify: `guidelines/Guidelines.md`: rewrite the "Look" section to match Global Constraints. Its title becomes "Look: warm journal (Ren, 2026-12-02)". It records the palette, Georgia headings, the 12px eyebrow exception, sage for done states and the Journal date.
- Commit: `design/oriri-revamp-preview.html`, as the reference the guidelines point to.

- [ ] **Step 1:** Run the dev server (`preview_start`) and check at 375×812 and at desktop width:
  - Home.
  - All four Check-in steps, including:
    - typing a budget clears the chip;
    - an area search with no match shows the no-match line;
    - Back on step 1 with `?again` goes to `/plan/day`.
  - The Day plan as a free-trial visitor and as a Member:
    - moving to tomorrow shows the right locked copy;
    - ticking turns the circle and the card sage;
    - the footer does not cover the last card or the tab bar.
  - Profile.
  - Join.
  - Admin, which must still look right.
- [ ] **Step 2:** Check the console for errors. Expected: none.
- [ ] **Step 3:** Run `npm test` and `npm run build`. Expected: both green.
- [ ] **Step 4:** Commit the guidelines and the preview.
- [ ] **Step 5:** Push `feat/revamp-look` and open the PR against `main`.
- [ ] **Step 6:** Deploy to staging (new.oriri.me) and repeat Step 1 on staging.
- [ ] **Step 7:** Stop. The merge and the www deploy wait for Khairul's yes.

## Out of scope (follow-ups)

- **The sign-in email** (`supabase/templates/magic-link.html`): Khairul pastes it into Supabase by hand, so it gets its own small change once the site is approved.
- **The Admin's own look.** It keeps its blush accent for now.
- **Reading past days' ticks from the server for Members** (the Journal date reads this device's log only). That would change what Bestie returns, so it is not part of a restyle.
