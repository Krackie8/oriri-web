/** Her day for one Pillar: Bestie's pick, then the other recommendations, all as full cards. She may do any or all of them. */
import type { ReactNode } from 'react';
import type { PlanItem } from './engine';
import { ideasHeading, ideasLine, type Focus } from './focus';

const partCls = 'mt-6 text-[18px] text-wb-ink';

export function IdeasToday({
  focus,
  cards,
  isDone,
  dayDone,
  card,
  arriving,
}: {
  focus: Focus;
  /** In the order Bestie ranked them, which a tick never changes. */
  cards: PlanItem[];
  isDone: (id: string) => boolean;
  dayDone: boolean;
  /** Draws one card, as an `li`. */
  card: (item: PlanItem) => ReactNode;
  /** Straight from the Check-in: the cards arrive one after another. */
  arriving: boolean;
}) {
  // None when it was retired during the day.
  const pick = cards.find((i) => i.choiceRank === 1);
  const others = cards.filter((i) => i !== pick);
  const several = cards.length > 1;
  return (
    <section aria-labelledby="wb-ideas" className="mt-8">
      <h2 id="wb-ideas" className="text-[24px] text-wb-ink">
        {ideasHeading(focus)}
      </h2>
      {/* It stays on the page when it has nothing to say, so the change after a tick is read out. */}
      {several && (
        <p aria-live="polite" className="mt-1 text-[15px] text-wb-soft">
          {ideasLine(focus, cards.length, cards.filter((i) => !isDone(i.id)).length, dayDone)}
        </p>
      )}
      {pick && (
        <>
          <h3 className={partCls}>Bestie's pick</h3>
          <ul className={arriving ? 'wb-fresh mt-3' : 'mt-3'}>{card(pick)}</ul>
        </>
      )}
      {others.length > 0 && (
        <>
          {several && <h3 className={partCls}>Other recommendations</h3>}
          <ul className={arriving ? 'wb-fresh wb-fresh--next mt-3 space-y-3' : 'mt-3 space-y-3'}>{others.map(card)}</ul>
        </>
      )}
    </section>
  );
}
