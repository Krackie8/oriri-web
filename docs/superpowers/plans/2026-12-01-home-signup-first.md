# Home page: sign-up first

Goal: more visitors start the Check-in from the home page (`/`). The Check-in leads to the Join gate on `/plan/day`, which is where women Join. The home page today sends its main button to the directory, says the same thing in four sections, and sells membership and features that aren't live. This plan restructures `src/app/wellness/bestie/HomeScreen.tsx` so that every section points to one action: **Plan my day**.

Spec: none in the repo. Khairul approved the restructure in chat on 2026-12-01 ("Build it on staging"). The binding rules are in `guidelines/Guidelines.md`.

## Global Constraints

- Follow `guidelines/Guidelines.md`:
  - **Never name a city in copy.**
  - **Never say** "waitlist", "premium", "VIP", "founding", "user" or "the AI".
  - **Say** "Join", "Member", "Check-in" and "Bestie".
  - No italics; the minimum text size is 14px.
  - Use only `wb-*` tokens; no hard-coded colours on Wellness pages.
  - Headings are uppercase `font-wb-serif`.
  - Pill buttons, built with `PillLink` from `bestie/kit.tsx`.
  - Mobile first, inside `Screen`.
  - Every control is reachable by keyboard and shows a focus ring.
- Every Check-in call to action goes to `withUtm('/plan/inputs')`. It tracks with `ctaClick(label, location)` from `../analytics/track`. The `label` is the button text, and `location` is one of `hero`, `how`, `guide`, `band` or `sticky`.
- The primary button's text is exactly **`Plan my day, free`**, everywhere.
- Don't change the Check-in, Join, Day or Membership screens. Don't change `MembershipCard` itself: it is still used on `OptionsScreen` and `GuestProfilePage`.
- `npm test` and `npm run build` pass.

## Task 1: Restructure the home page sections

Files: `src/app/wellness/bestie/HomeScreen.tsx` and `src/app/wellness/bestie/PhoneShowcase.tsx`.

The new order of `HomeScreen` is: `Hero`, `RenNote`, `HowItWorks` (with `PhoneShowcase` inside it, or right after it), `Directory`, `UpcomingMeetups`, `PlumBand`. **Remove** `BestieIntro`, `AppFeatures` and the home page's `MembershipCard`. Delete any components, constants and imports that are no longer used. Leave `MeetupEvents` exported, because other files may import it: check with grep.

1. **Hero:**
   - Keep the photo and the layout.
   - Eyebrow: keep "Wellness Bestie by ORIRI".
   - h1, on two lines: `Your day,` / `planned in 2 minutes`.
   - Subline: `Tell Bestie your energy, time and budget. Get a Move, Meal, Mindset and Meet up that fit.`
   - The primary pill button is `Plan my day, free`, linking to `withUtm('/plan/inputs')`, with `ctaClick('Plan my day, free', 'hero')`. It replaces the "Explore the guide" button. Style it like the current hero button.
   - Under it, in small white/80 text: `Free to join. No app, no card.`
   - Replace the old handwritten `HandLink` with a plain, smaller text link: `Or browse Ren’s favourite places`. It links to `#guide`, with `ctaClick('Browse favourites', 'hero')`, and is underlined, white/90, 15px.
   - Give the hero section an `id="hero"` (Task 2 needs it).
2. **RenNote** (new, small): a `Screen` block on `bg-wb-shell` with `py-10`.
   - Left: a 56px circle in `bg-wb-plum` with the white letter "R" in `font-wb-serif`, `aria-hidden`. There is no photo of Ren yet.
   - Right: a handwritten line in `var(--font-wb-hand)`, 22px, `text-wb-plum`: `I built Bestie to plan the day I wish someone had planned for me.`
   - Under it, 15px `text-wb-soft`: `It started with Tea for Two, our podcast. Now Bestie fits real places and real people into your busy day. — Ren`
   - Then `InstagramLink` from `../components/ui`, with `location="home_ren"` and `variant="text"`.
3. **HowItWorks:**
   - Eyebrow `How it works`.
   - h2 `Check in. Get your day. Tick it off.`
   - Keep the three `STEPS` cards. Change step 3's body to: `Tick what you’ve done. Bestie learns what works for you, so tomorrow fits better.`
   - Then the phone showcase.
   - Then a `Plan my day, free` `PillLink` (full width, `mt-8`), with `ctaClick('Plan my day, free', 'how')`.
   - In `PhoneShowcase.tsx`:
     - Drop its own eyebrow and h2 if they repeat the section above. If you remove them, keep the component's visual.
     - Change the 4th note from the "Say hi with Premium" text to `Meet up picks bring you to Stepsisters walks and events.`
     - Leave the mock phone's internal text alone.
3. **Directory:**
   - Keep it as it is, with `id="guide"`.
   - Change the top line from `My favourites · free to explore` to `Ren’s favourites`.
   - Change the sub line to `Bestie fits places like these into your day. Tap a name to see why I love it.`
   - After the tab panel, add a `Plan my day, free` `PillLink` (full width, `mt-6`), with `ctaClick('Plan my day, free', 'guide')`.
4. **UpcomingMeetups** (new):
   - Use the existing `useUpcoming()` hook.
   - If it returns null or an empty list, render nothing (return null).
   - Otherwise show a `Screen` with `pt-14`, eyebrow `Meet up`, and h2 `Come say hi`.
   - Add one line: `Stepsisters walks and events, free to join.`
   - Then the list of `EventItem` rows, in a white card like the directory's panel.
   - Reuse `EventItem` as it is.
5. **PlumBand** (closing band):
   - h2 on two lines: `Free,` / `every day`.
   - Body: `Check in in two minutes and see your day straight away. No card, no app download.`
   - The button text is `Plan my day, free`, with `ctaClick('Plan my day, free', 'band')`.
   - Give the section `id="plan-band"` (Task 2 needs it).

## Task 2: Sticky "Plan my day" bar on phones

File: `src/app/wellness/bestie/HomeScreen.tsx`. You may add one small file for a pure visibility rule (for example `bestie/stickyCta.ts`), with a vitest test.

- The home page shows a fixed bar holding one full-width `Plan my day, free` `PillLink`, with `ctaClick('Plan my day, free', 'sticky')`.
- **When it shows:** only while the hero (`#hero`) is out of view **and** the closing band (`#plan-band`) is not yet in view. Use `IntersectionObserver`, and if it's missing, never show the bar. Put the decision in a pure function, `showStickyCta({ heroVisible, bandVisible })`, which returns `!heroVisible && !bandVisible`, and test it.
- **Where it sits:**
  - Fixed, inside the same 390–430px column as `Screen`, centred.
  - **It sits just above the site's fixed bottom tab bar** (Home, Podcast, Bestie, Shop, Profile). Find that bar's height in the layout (search `WellnessSite.tsx` and its components), and offset by it, including `env(safe-area-inset-bottom)` if the bar uses it.
  - Background `bg-wb-paper/95` with a top hairline `border-wb-sand`; padding of 12px on the sides and 10px vertically.
  - z-index below any modal or cookie banner. Check what the cookie banner uses.
- **Motion:** it fades and slides in with a CSS transition. With `prefers-reduced-motion`, there's no slide.
- **Accessibility:** when it's hidden it is `aria-hidden` and its link has `tabIndex={-1}`, so keyboard users don't tab to an invisible button.
- Don't show it on any page other than `/`, which follows from it being rendered by `HomeScreen`.
