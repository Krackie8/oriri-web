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
  showWaitlist: boolean;
}

/** Monday to Sunday of the week that holds `today`. */
export function weekOf(today: Date): Date[] {
  const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - ((today.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i));
}

/** `done` is the ticked count for that day (null when nothing is logged); `total` is the size of today's live plan. */
export function journalDay(today: Date, index: number, isMember: boolean, done: number | null, total = 4): JournalDay {
  const todayIdx = (today.getDay() + 6) % 7;
  const d = weekOf(today)[index];
  const dayName = d.toLocaleDateString('en-GB', { weekday: 'long' });
  const dateLine = `${d.getDate()} ${d.toLocaleDateString('en-GB', { month: 'long' })}`;
  const tag =
    index === todayIdx ? 'Today' : index === todayIdx - 1 ? 'Yesterday' : index === todayIdx + 1 ? 'Tomorrow' : index < todayIdx ? 'Earlier this week' : 'Later this week';

  if (index > todayIdx) {
    const copy = dayCopy(isMember);
    return { tag, dayName, dateLine, note: '', locked: true, lockedTitle: copy.lockedTitle(dayName), lockedBody: copy.lockedBody, showWaitlist: copy.showWaitlist };
  }
  const note =
    index === todayIdx
      ? `${done ?? 0} of ${total} done today.`
      : done === null
        ? 'Nothing ticked on this device that day.'
        : `${dayName}: ${done} of ${total} done.`;
  return { tag, dayName, dateLine, note, locked: false, showWaitlist: false };
}
