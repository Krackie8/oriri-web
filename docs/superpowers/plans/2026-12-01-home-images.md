# Home page: more photos, less text

This follows [[2026-12-01-home-signup-first]] and builds on the same branch (`feat/home-signup-first`, PR #123). On 2026-12-01 Khairul said the new home page "looks much better", but it is too text-heavy and needs more images. Ren approved her line and supplied her photo.

## Global Constraints

- `guidelines/Guidelines.md` applies:
  - photos are real photos;
  - only `wb-*` tokens, so no new hard-coded colours;
  - no italics; the minimum text size is 14px; mobile first, inside `Screen`.
- **Use only these photos.** They are already in the repo, and their meaning is known:
  - **Ren:** `src/assets/ren.jpg` (320×320, already added and cropped). Import it the way `picks.ts` imports `tea-for-two.jpg`.
  - **Pillars:** the `image` field of each entry in `PILLARS` in `src/app/wellness/bestie/picks.ts`. Read it from there; don't copy the IDs.
  - **Stepsisters walk:** the image of the `Stepsisters sunset walk` pick in `PILLARS` (the meetup pillar's first pick). Read it from `PILLARS`.
- Every photo below the fold uses `loading="lazy"`. The `Photo` component in `bestie/kit.tsx` does this already, so use it where it fits.
- **Alt text:**
  - Ren's photo gets `alt="Ren"`.
  - A photo whose label is shown next to it, or that is decorative, gets `alt=""`.
- Copy, links, `ctaClick` labels, the `#hero` and `#plan-band` ids and the sticky bar logic don't change.
- `npm test` and `npm run build` pass.

## Task 1: Add the photos

File: `src/app/wellness/bestie/HomeScreen.tsx`. You may add one small presentational component in the same file.

1. **RenNote:** replace the "R" monogram circle with Ren's photo.
   - 72×72, `rounded-full`, `object-cover`, `shrink-0`, `alt="Ren"`.
   - Line it up with the top of the handwritten line, as the monogram was.
2. **HowItWorks:** directly under the h2, before the three step cards, add a **2×2 grid of the four Pillars**, in `PILLARS` order.
   - Each tile:
     - `aspect-square`, `rounded-[16px]`, `overflow-hidden`, `relative`;
     - the pillar photo (`Photo`, w=400, h=400) filling it;
     - a bottom gradient for legibility: `bg-gradient-to-t from-black/60 to-transparent`, the same black-alpha style the hero uses;
     - the pillar name bottom-left in white, uppercase `font-wb-serif`, 16px.
   - Show the meetup pillar's name as **"Meet up"**.
   - The tiles are not links, and their photos are `alt=""`.
   - Gap `gap-3`, `mt-6`.
3. **Directory:** at the top of the white tab panel, above the "covers" line, show the selected pillar's photo.
   - `aspect-[16/9]`, `rounded-[12px]`, `mt-4`, full width, `alt=""`.
   - It changes when the tab changes. Map the directory's pillar names to `PILLARS` by key.
4. **UpcomingMeetups:** between the intro line and the event list, add the Stepsisters walk photo.
   - `aspect-[16/9]`, `rounded-[16px]`, `mt-5`, `alt=""`.
   - The section still renders nothing when there are no events.
5. **PlumBand:** give the closing band the meetup pillar's photo as a full-bleed background.
   - Use an absolutely positioned `img` with `object-cover`, `loading="lazy"` and `alt=""`, with the section set to `relative overflow-hidden`.
   - Lay a `bg-wb-plum/85` overlay over it, so the white text stays at least as readable as now.
   - Keep `id="plan-band"` on the section.
