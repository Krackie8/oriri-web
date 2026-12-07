# A Day plan covers only the Pillars that fit her: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A full Day plan leaves out any Pillar where nothing fits her input. Light versions are
goal-matched picks, not fill-ins. Connect-only items are offered for every goal.

**Architecture:** Only `fit()` and `offered()` change, in `supabase/functions/server/bestie.ts`.
The quick pick-me-up, swap and the new-for-you slot keep their logic.

**Tech Stack:** TypeScript and Vitest (Supabase edge function code).

**Spec:** `docs/superpowers/specs/2026-12-07-day-plan-pillars-optional-design.md`

## Global Constraints

- `BESTIE_ENGINE_VERSION` goes from `bestie-4` to `bestie-5`.
- Quick items (light, not fallback) stay out of plans of 30 minutes or more (DEC-049).
- A plan is never empty, and never runs over her time or budget.

## Review Focus

- No goal (`goal: null`, an API caller): light versions never match, so she gets full picks only,
  plus one quick pick if nothing else fits.
- A budget of 0 and low energy with 30 minutes: the plan may hold only one or two cards. It must
  not be empty.
- Swap on a light Suggestion still offers a light version of the same Pillar.
- The why line of a light pick says "Short on time" only when a fuller item fitted her budget but
  not her time.

---

### Task 1: Pillars only when something fits

**Files:**
- Modify: `supabase/functions/server/bestie.ts`, in `offered` (about line 432) and `fit` (about
  lines 455-489), plus the engine version on line 37.
- Test: `supabase/functions/server/bestie.test.ts`

**Interfaces:** `fit(catalogue, ctx): { items: CatalogueItem[]; shortOnTime: Set<string> }` keeps
its signature.

- [ ] **Step 1: Write the failing tests.**
  - "leaves out Meet up when nothing for Meet up fits her": low energy, 30 min, AED 0, Unwind. The
    plan has no `meet_up`, and no Suggestion has the slug `reachout`.
  - "offers the Stepsisters meetup or a friend walk to any goal": steady, 120 min, AED 0, Unwind.
    Some Suggestion covers `meet_up`.
  - "a light version gets in only when it suits her goal": every light Suggestion in an Unwind
    plan has `unwind` among its item's goals. Check by slug against `FIRST_SEED`.
  - "never empty" across the energy × time × budget × goal grid. This replaces "never leaves a
    Pillar empty". It still checks time, budget and energy, plus one pick per Pillar at most.
- [ ] **Step 2: Run** `npx vitest run supabase/functions/server/bestie.test.ts`. The new tests fail.
- [ ] **Step 3: Implement.**
  - In `offered`, keep only the energy check.
  - In `fit`, one pass per Pillar. Candidates: `!i.light` (not banned, offered), or `i.light &&
    i.fallback && goal matches && energy fits`. The time and budget must fit. Sort by `better`,
    with full before light at equal standing: put a `light ? 0 : 1` key right after the goal key
    in `rank`.
  - Drop `reserveAfter` and the forced fill-in loop.
  - If nothing is picked, take the quickest light item that fits her time.
  - `shortOnTime`: a light pick whose Pillar had a full offered item within budget.
  - Bump the engine version to `bestie-5`.
- [ ] **Step 4: Update the old tests that asserted four Pillars or the `reachout` fill-in** to
  the new rules, then run the whole suite with `npx vitest run`. Everything passes, including the
  fingerprint test.
- [ ] **Step 5: Commit.**
