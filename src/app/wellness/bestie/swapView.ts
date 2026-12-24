import { describeTime, type PlanItem } from './engine';
import { travelLine } from './placesCopy';
import type { SwapOption } from '../functionClient';

/** The small line under a swap choice's title: time, and "light" when it is a light version. Never a price (DEC-026). */
export const itemMeta = (o: { minutes: number; light: boolean }) => `${describeTime(o.minutes)}${o.light ? ' · light' : ''}`;

/** One row of the choice list. */
export interface Choice {
  id: string;
  title: string;
  meta: string;
  /** Left out for the choices for one Pillar, where it would be the same on every row. */
  why?: string;
}

export const choiceOfSwap = (o: SwapOption): Choice => ({ id: o.catalogueItemId, title: o.title, meta: itemMeta(o), why: o.why });

/** One of the choices for her one Pillar. */
export const choiceOf = (i: PlanItem): Choice => ({
  id: i.id,
  title: i.title,
  meta: `${itemMeta({ minutes: i.minutes, light: !!i.light })}${i.travelMin ? ` ${travelLine(i.travelMin)}` : ''}${i.newForYou ? ' · New for you' : ''}`,
});
