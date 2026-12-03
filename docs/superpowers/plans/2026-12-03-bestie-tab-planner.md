# Bestie tab → today's planner Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tapping the Bestie tab takes anyone to today's planner: the check-in, or a Member's plan for today.

**Architecture:** `/bestie` renders the existing `InputScreen`, which already sends a Member with a plan today to
`/plan/day` (`checkInGate` in `returning.ts`). The Stepsisters meetups move to an always-rendered section on Home
(`id="stepsisters"`), and `/bestie` forwards old meetup links there. The tab bar marks Bestie on `/bestie` and `/plan/*`.

**Tech Stack:** React 18, react-router-dom, Tailwind, Vitest (`npm test`), build `npm run build`.

**Spec:** `docs/superpowers/specs/2026-12-03-bestie-tab-planner-design.md`

## Global Constraints

- Do not change the check-in or Day plan screens' content or flow, the `/plan/*` routes, or any `track`/`ctaClick` event name or label.
- Meetup links must keep working: `/bestie#stepsisters`, `/bestie?event=<id>#stepsisters`, `/community`.
- Copy follows `guidelines/Guidelines.md`; no promises of features that aren't built (#82 guard test `joinCopy.test.ts` must stay green).
- Branch: `feat/bestie-tab-planner`. Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. A shared event link `/bestie?event=<id>#stepsisters` opens on Home with that event expanded and scrolled to (Task 3 test + Task 4 browser check).
2. On `/bestie` the check-in's pinned Continue bar sits above the tab bar, not under it, including on an iPhone safe area (Task 3 step + Task 4 check).
3. With no upcoming events, `/#stepsisters` still lands on a Stepsisters section with the @ren_reset line (Task 2 step + Task 4 check).
4. A Member with a plan today who taps Bestie sees "Loading your day…" then her plan, never a flash of the check-in (existing `checkInGate` tests; Task 4 check).
5. `/plan/day` reached from `/bestie` keeps the Bestie tab lit (Task 1 test).

---

### Task 1: Bestie tab is lit on the planner

**Files:**
- Modify: `src/app/components/BottomTabBar.tsx`
- Test: `src/app/components/bottomTab.test.ts`

**Interfaces:**
- Produces: `export function currentTab(pathname: string): Tab` and `export type Tab` from `BottomTabBar.tsx`.

- [ ] **Step 1: Write the failing test** `bottomTab.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { currentTab } from './BottomTabBar'

describe('currentTab', () => {
  it('lights Bestie on the Bestie tab and the planner', () => {
    for (const p of ['/bestie', '/plan', '/plan/inputs', '/plan/day']) expect(currentTab(p)).toBe('bestie')
  })
  it('keeps the other tabs', () => {
    expect(currentTab('/')).toBe('home')
    expect(currentTab('/podcast')).toBe('podcast')
    expect(currentTab('/shop')).toBe('shop')
    expect(currentTab('/profile')).toBe('profile')
    expect(currentTab('/about')).toBe('home')
  })
})
```

- [ ] **Step 2:** `npx vitest run src/app/components/bottomTab.test.ts` → FAIL (`currentTab` is not exported).
- [ ] **Step 3:** Move the inline `current` ternary into `currentTab`, with `/bestie` or `/plan` → `'bestie'`. Update the two comments that say Bestie is "the community" and that the free plan "counts as Home".
- [ ] **Step 4:** Re-run → PASS.
- [ ] **Step 5:** Commit `Bestie tab stays lit on the planner`.

### Task 2: Stepsisters becomes a section on Home

**Files:**
- Create: `src/app/wellness/bestie/meetupLinks.ts`
- Test: `src/app/wellness/bestie/meetupLinks.test.ts`
- Modify: `src/app/wellness/bestie/HomeScreen.tsx` (`UpcomingMeetups`, `eventShareUrl`, directory `internal` link at ~103), `engine.ts:161`, `picks.ts:63`, `DayScreen.tsx:574`, `components/Chrome.tsx:50`, `WellnessSite.tsx` `/community` route

**Interfaces:**
- Produces: `export const MEETUPS_PATH = '/#stepsisters'` and `export function eventSharePath(id: string): string` in `meetupLinks.ts`.

- [ ] **Step 1: Write the failing test**:

```ts
import { describe, it, expect } from 'vitest'
import { MEETUPS_PATH, eventSharePath } from './meetupLinks'

describe('meetup links', () => {
  it('point at the Stepsisters section on Home', () => expect(MEETUPS_PATH).toBe('/#stepsisters'))
  it('share one event on Home, encoded', () => expect(eventSharePath('a b')).toBe('/?event=a%20b#stepsisters'))
})
```

- [ ] **Step 2:** Run → FAIL (module missing).
- [ ] **Step 3:** Create `meetupLinks.ts`. `eventShareUrl` becomes `location.origin + eventSharePath(id)`. Replace every internal `'/bestie#stepsisters'` listed above with `MEETUPS_PATH` (in `engine.ts` and `picks.ts` a literal `'/#stepsisters'` is fine if importing would create a cycle). `/community` → `<Navigate to={MEETUPS_PATH} replace />`.
- [ ] **Step 4:** Rename `UpcomingMeetups` to `Stepsisters`. It always renders, wrapped in `<section id="stepsisters" className="scroll-mt-24">`, keeping its eyebrow, heading and photo. With events it shows the list as now. Under the list, or alone when there are none, show `New dates go up on @ren_reset.` using the `INSTAGRAM_URL` link markup from `pages/BestiePage.tsx`.
- [ ] **Step 5:** `npx vitest run src/app/wellness` → PASS. Update `engine.test.ts` only if it asserts the old URL.
- [ ] **Step 6:** Commit `Stepsisters meetups live on Home`.

### Task 3: `/bestie` is the planner

**Files:**
- Modify: `src/app/wellness/bestie/meetupLinks.ts`, `meetupLinks.test.ts`
- Modify: `src/app/wellness/pages/BestiePage.tsx` (rewrite), `bestie/InputScreen.tsx`, `bestie/kit.tsx` (`FooterBar`), `bestie/HomeScreen.tsx` (remove `MeetupEvents` and `EventList` if now unused), `wellness/seo.json` (`/bestie`), `scripts/seo-pages.mjs:53`

**Interfaces:**
- Consumes: `MEETUPS_PATH` (Task 2).
- Produces: `export function meetupForward(search: string, hash: string): string | null` and `InputScreen({ withTabs }: { withTabs?: boolean })`.

- [ ] **Step 1: Add the failing tests** to `meetupLinks.test.ts`:

```ts
describe('meetupForward', () => {
  it('sends old meetup links to Home', () => {
    expect(meetupForward('', '#stepsisters')).toBe('/#stepsisters')
    expect(meetupForward('?event=e1', '#stepsisters')).toBe('/?event=e1#stepsisters')
    expect(meetupForward('?event=e1', '')).toBe('/?event=e1#stepsisters')
  })
  it('leaves the planner alone', () => {
    expect(meetupForward('', '')).toBeNull()
    expect(meetupForward('?utm_source=x', '')).toBeNull()
  })
})
```

- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement `meetupForward`. When the hash is `#stepsisters` or the search has `event`, return `'/' + search + '#stepsisters'` (keep the whole search so UTM tags survive). Otherwise return `null`.
- [ ] **Step 4:** Rewrite `BestiePage`: `const to = meetupForward(location.search, location.hash)`. If `to` is set, return `<Navigate to={to} replace />`. Otherwise return `<InputScreen withTabs />`. Delete `YourProfile` and the meetups section. Update the file comment.
- [ ] **Step 5:** Add `aboveTabs?: boolean` to `FooterBar`. When it is set, use `bottom-[calc(4rem+env(safe-area-inset-bottom))]` and no safe-area bottom padding. Otherwise keep `bottom-0` as now. `InputScreen` passes `aboveTabs={withTabs}` to its `FooterBar`. On `/bestie` the tab bar shows, because `showTabs` only hides on `/plan/inputs`.
- [ ] **Step 6:** Set `seo.json` `/bestie` to title `Plan your day with Bestie · Wellness Bestie by ORIRI`, description `Tell Bestie how you feel, how much time you have and your budget. She plans your day in Dubai: Move, Meal, Mindset and Meet up. Free.`, h1 `Plan your day with Bestie`, and text matching that description. Set `seo-pages.mjs` label to `'Bestie'`. Copy for the `/bestie` SEO text comes from the existing hero line on Home.
- [ ] **Step 7:** `npm test` → all pass. `npm run build` → succeeds. Ignore the 135 known `tsc` errors; add no new ones in the changed files.
- [ ] **Step 8:** Commit `The Bestie tab opens today's planner`.

### Task 4: Check it in the browser

- [ ] **Step 1:** Start the preview (`preview_start` `oriri-web`, port 8443 or 8444) at a mobile viewport. Signed out, tap Bestie: the check-in shows, the tab bar shows, Bestie is lit and Continue sits above the tab bar. Step through to "Almost there".
- [ ] **Step 2:** Open `/bestie#stepsisters` and `/community`: both land on Home's Stepsisters section. Open `/bestie?event=<a real upcoming id>#stepsisters`: Home, with that event expanded.
- [ ] **Step 3:** Signed in as the #99 test Member (`cc79ffc3…`), with a plan today, tap Bestie: "Loading your day…" then `/plan/day`, with Bestie lit. Without a plan: the check-in with the morning card. If no test sign-in is available, say so; don't use Khairul's admin account without asking.
- [ ] **Step 4:** Screenshot each state for Khairul.
