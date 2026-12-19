/** What her Profile card says (12-19): the headline, the one line about her, the three numbers and her Showcase. Pure. */
import type { JournalEntry, PillarNumbers } from '../functionClient'
import { CHART_AXES } from './progressView'

type Axis = (typeof CHART_AXES)[number]

/**
 * "Blooming in …": the Pillar she grew most in the last 30 days. A tie goes to her higher Level, then to the chart's
 * order. It names where she is growing, never who she beats, and carries no Level number (the card can be shared).
 */
export function bloomingPillar(levels: PillarNumbers, levels30: PillarNumbers): Axis {
  return CHART_AXES.reduce((a, b) => {
    const ga = levels[a] - levels30[a]
    const gb = levels[b] - levels30[b]
    return gb > ga || (gb === ga && levels[b] > levels[a]) ? b : a
  })
}

/** Her name leads when she has given one, with her Status under it; otherwise the Status is the headline. */
export function cardHeadline(firstName: string | null | undefined, status: string): { title: string; status: string | null } {
  return firstName ? { title: firstName, status } : { title: status, status: null }
}

export function cardStats(v: { streak?: number; badges: number; fullDays?: number }): { n: number; label: string }[] {
  return [
    { n: v.streak ?? 0, label: 'Streak days' },
    { n: v.badges, label: 'Badges' },
    { n: v.fullDays ?? 0, label: 'Full days' },
  ]
}

export const SHOWCASE_SIZE = 6

/** Her Showcase for now: the latest six Journal photos. Choosing her own six comes with game step 2. */
export function showcasePhotos(entries: JournalEntry[]): { id: string; url: string; title: string }[] {
  return entries
    .filter((e): e is JournalEntry & { photoUrl: string } => !!e.photoUrl)
    .slice(0, SHOWCASE_SIZE)
    .map((e) => ({ id: e.completionId, url: e.photoUrl, title: e.title }))
}

/** How to earn a locked Full or Big day step: full_30 → "30 days of 30 minutes or more." */
export function lockedLine(key: string): string {
  const [kind, n] = key.split('_')
  const minutes = kind === 'big' ? 90 : 30
  return n === '1' ? `A day of ${minutes} minutes or more.` : `${n} days of ${minutes} minutes or more.`
}
