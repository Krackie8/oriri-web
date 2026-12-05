/** "Know a good spot?": what the form asks, and when it may be sent. The server checks all of it again. */
import { DUBAI_AREAS } from '../content';
import type { Pillar } from '../functionClient/bestie';

/** The Home areas and 'Dubai (other)', never 'Somewhere else'. */
export const SUGGEST_AREAS: string[] = [...DUBAI_AREAS.filter((a) => a !== 'Somewhere else'), 'Dubai (other)'];

export const SUGGEST_PILLARS: { value: Pillar; label: string }[] = [
  { value: 'move', label: 'Move' },
  { value: 'meal', label: 'Meal' },
  { value: 'mindset', label: 'Mindset' },
  { value: 'meet_up', label: 'Meet up' },
];

export const SUGGEST_COPY = {
  link: 'Know a good spot?',
  name: 'Name',
  website: 'Its website',
  hint: 'The place’s own website, not Instagram or a delivery app',
  area: 'Area',
  pillar: 'For',
  send: 'Send to Ren',
  done: 'Thanks, Ren will take a look.',
} as const;

export interface SuggestionForm { name: string; website: string; area: string; pillar: string }

/** The first thing to fix, in plain words, or null when it is ready to send. */
export function suggestionProblem(f: SuggestionForm): string | null {
  if (!f.name.trim()) return 'Add the place’s name.';
  const w = f.website.trim();
  let u: URL | null = null;
  try { u = new URL(w); } catch { u = null; }
  if (!u || u.protocol !== 'https:' || !u.hostname) return 'Add the place’s own website, starting with https://.';
  if (!SUGGEST_AREAS.includes(f.area)) return 'Pick an area.';
  if (!SUGGEST_PILLARS.some((p) => p.value === f.pillar)) return 'Pick what it is for.';
  return null;
}

export const validSuggestion = (f: SuggestionForm): boolean => suggestionProblem(f) === null;
