import { describeTime } from './engine';
import { reasonShown } from './focus';
import type { SwapOption } from '../functionClient';

/** The small line under a swap choice's title: time, and "light" when it is a light version. Never a price (DEC-026). */
export const itemMeta = (o: { minutes: number; light: boolean }) => `${describeTime(o.minutes)}${o.light ? ' · light' : ''}`;

/** One row of the Swap panel. */
export interface Choice {
  id: string;
  title: string;
  meta: string;
  why: string;
}

export const choiceOfSwap = (o: SwapOption): Choice => ({ id: o.catalogueItemId, title: o.title, meta: itemMeta(o), why: reasonShown(o.why) });
