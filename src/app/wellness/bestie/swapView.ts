import { describeTime } from './engine';

/** The small line under a swap choice's title: time, and "light" when it is a light version. Never a price (DEC-026). */
export const itemMeta = (o: { minutes: number; light: boolean }) => `${describeTime(o.minutes)}${o.light ? ' · light' : ''}`;
