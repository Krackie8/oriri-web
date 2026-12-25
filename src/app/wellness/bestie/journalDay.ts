/** The Day plan's Journal date: one day of the week, with the day name and the date on separate lines. */
import { dayCopy } from './dayCopy';

export interface JournalDay {
  tag: string;
  dayName: string;
  dateLine: string;
  note: string;
  locked: boolean;
  lockedTitle?: string;
  lockedBody?: string;
  showJoin: boolean;
}

/** Monday to Sunday of the week that holds `today`. */
export function weekOf(today: Date): Date[] {
  const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - ((today.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i));
}

/** What a day's ticks add up to: today from the live plan, a past day from this device's log for that day. */
export interface DayTicks {
  done: number;
  total: number;
}

/** `ticks` is null when this device has no log for that day. */
export function journalDay(today: Date, index: number, isMember: boolean, ticks: DayTicks | null): JournalDay {
  const todayIdx = (today.getDay() + 6) % 7;
  const d = weekOf(today)[index];
  const dayName = d.toLocaleDateString('en-GB', { weekday: 'long' });
  const dateLine = `${d.getDate()} ${d.toLocaleDateString('en-GB', { month: 'long' })}`;
  const tag =
    index === todayIdx ? 'Today' : index === todayIdx - 1 ? 'Yesterday' : index === todayIdx + 1 ? 'Tomorrow' : index < todayIdx ? 'Earlier this week' : 'Later this week';

  if (index > todayIdx) {
    const copy = dayCopy(isMember);
    return { tag, dayName, dateLine, note: '', locked: true, lockedTitle: copy.lockedTitle(dayName), lockedBody: copy.lockedBody, showJoin: copy.showJoin };
  }
  const note =
    index === todayIdx
      ? ticks?.total === 0 ? '' : `${ticks?.done ?? 0} of ${ticks?.total ?? 0} done today.`
      : ticks === null
        ? isMember
          ? `Your ticks for ${dayName} are in Your Journal below.`
          : 'Nothing ticked on this device that day.'
        : `${dayName}: ${ticks.done} of ${ticks.total} done.`;
  return { tag, dayName, dateLine, note, locked: false, showJoin: false };
}
