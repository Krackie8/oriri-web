/**
 * A Member's Day plan comes from Bestie on the server (#70, ADR-0003). These turn her answers into
 * a Check-in, and the server plan into the rows the Day screen already draws. Places and links
 * come from the engine's option with the same slug; an item without one shows its title only.
 */
import { PLAN_PILLAR, money, presentOption, type Plan, type PlanInputs, type PlanItem } from './engine';
import { FIRST_BREATH_ID } from './firstBreath';
import { PILLAR_NAME, joinNames } from './focus';
import { isBreath } from './dayParts';
import type { CheckInInput, ServerDayPlan, ServerSuggestion } from '../functionClient';

export function toServerCheckIn(i: PlanInputs): CheckInInput {
  return {
    energy: i.energy.toLowerCase() as CheckInInput['energy'],
    minutes: i.minutes,
    budgetAed: i.budget,
    focus: i.focus,
    ...(i.area ? { area: i.area } : {}),
  };
}

/**
 * The server's note, unless it says which Pillars fill her time and the cards no longer do: she has skipped one, say.
 * The server's note never changes with a skip.
 */
function noteFor(p: ServerDayPlan): string | null {
  const { focus } = p.checkIn;
  const note = p.note ?? null;
  if (!focus || !note?.endsWith('Save the rest for a longer day.')) return note;
  const cards = p.suggestions.filter((s) => s.slug !== FIRST_BREATH_ID);
  const covered = focus.filter((f) => cards.some((s) => s.pillar === f || s.pillars.includes(f)));
  return note.startsWith(`${joinNames(covered)} fill`) ? note : null;
}

export function fromServerPlan(p: ServerDayPlan): Plan {
  const { focus } = p.checkIn;
  const toItem = (s: ServerSuggestion): PlanItem => {
    const shown = presentOption(s.slug, p.checkIn.area, p.date);
    const pillar = s.pillar ?? s.pillars[0];
    // With a focus, the Pillar it is filed under, and another only when she picked that too.
    const named = focus ? [pillar, ...s.pillars.filter((x) => x !== pillar && focus.includes(x))] : s.pillars;
    const label = named.map((x) => PILLAR_NAME[x]).join(' + ') + (s.light ? ' · light' : '') + (s.newForYou ? ' · new for you' : '');
    const isPlace = s.placeScope != null;
    return {
      id: s.id,
      slug: s.slug,
      choiceRank: s.choiceRank,
      pillar: PLAN_PILLAR[pillar],
      label,
      title: s.title,
      venue: isPlace ? '' : (shown?.venue ?? ''),
      reason: s.why,
      cost: s.costAed,
      priceLabel: shown?.priceLabel ?? money(s.costAed),
      minutes: s.minutes,
      links: isPlace ? [] : (shown?.links ?? []),
      ...(isPlace ? { places: s.places ?? [], placeScope: s.placeScope, travelMin: s.travelMin ?? 0, searchUrl: s.searchUrl ?? null } : {}),
      ...(s.done ? { completionId: s.done.completionId } : {}),
      steps: shown?.steps,
      feel: s.feel ?? null,
      proof: { readyAt: s.readyAt, needsReflection: s.needsReflection ?? (s.pillars.includes('mindset') && s.slug !== FIRST_BREATH_ID), done: s.done ?? null },
    };
  };
  const own = p.suggestions.map(toItem);
  // One Pillar: Bestie's pick, the other recommendations in rank order, then her minute with Bestie.
  const items = focus?.length === 1 ? [...own.filter((i) => !isBreath(i)), ...(p.choices ?? []).map(toItem), ...own.filter(isBreath)] : own;
  const total = items.reduce((t, x) => t + x.cost, 0);
  return { items, total, totalLabel: money(total), minutes: items.reduce((t, x) => t + x.minutes + (x.travelMin ?? 0), 0), note: noteFor(p) };
}
