/**
 * Every event made in admin, as short summaries for the Meet up tab of Ren's favourites: Stepsisters meet-ups and
 * recaps (moments) and partner events. Ids match the meetups section on Home (`m-…`, `e-…`), so an upcoming one can
 * open there to book. A recap is always past, whatever its date.
 */
import type { StepsistersMoment, WellnessEvent } from '../../utils/wellnessApi';

export type MeetupSummary = { id: string; title: string; date: string; tag: string; description: string };

type MomentIn = Pick<StepsistersMoment, 'id' | 'title' | 'type' | 'date' | 'description'>;
type EventIn = Pick<WellnessEvent, 'id' | 'title' | 'date' | 'description' | 'partner' | 'category'>;

/** `today` is YYYY-MM-DD; an event dated today counts as upcoming. */
export function meetupSummaries(moments: MomentIn[], events: EventIn[], today: string): { upcoming: MeetupSummary[]; past: MeetupSummary[] } {
  const upcoming: MeetupSummary[] = [];
  const past: MeetupSummary[] = [];
  for (const m of moments) {
    if (!m.date) continue;
    const row = { id: `m-${m.id}`, title: m.title, date: m.date, tag: 'Stepsisters', description: m.description || '' };
    (m.type !== 'recap' && m.date >= today ? upcoming : past).push(row);
  }
  for (const e of events) {
    if (!e.date) continue;
    const row = { id: `e-${e.id}`, title: e.title, date: e.date, tag: e.partner || e.category || 'Wellness event', description: e.description || '' };
    (e.date >= today ? upcoming : past).push(row);
  }
  upcoming.sort((a, b) => a.date.localeCompare(b.date));
  past.sort((a, b) => b.date.localeCompare(a.date));
  return { upcoming, past };
}

/** "Sun 22 Nov", with the year added when it isn't this year's. */
export function eventDateLabel(date: string, today: string): string {
  const d = new Date(`${date}T00:00`);
  const label = d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '');
  return date.slice(0, 4) === today.slice(0, 4) ? label : `${label} ${date.slice(0, 4)}`;
}
