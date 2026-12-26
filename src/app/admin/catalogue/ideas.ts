/** The words of "Ideas from Members". Totals only: nothing here can name a Member. */
import type { Idea, Ideas } from '../../wellness/functionClient/admin'
import { PILLAR_NAME, type Focus } from '../../wellness/bestie/focus'

export const IDEAS_COPY = {
  title: 'Ideas from Members',
  hint: 'What Members add themselves that Bestie doesn’t suggest yet. Totals only: no names, notes or photos.',
  next: 'Bestie suggests nothing from here by itself. Claude checks the ones you choose, then asks you again.',
  empty: 'No new ideas yet.',
  use: 'Use it',
  no: 'Not for Bestie',
} as const

/** "Play padel (Move)": one activity can be in two Pillars. */
export const ideaName = (i: Idea): string => `${i.phrase} (${PILLAR_NAME[i.pillar as Focus] ?? i.pillar})`

const times = (n: number) => (n === 1 ? 'Once' : n === 2 ? 'Twice' : `${n} times`)

/** "Move · 4 times · 3 with someone · JLT 2, Al Quoz 1" */
export const ideaLine = (i: Idea): string =>
  [PILLAR_NAME[i.pillar as Focus] ?? i.pillar, times(i.times), i.withSomeone > 0 && `${i.withSomeone} with someone`, i.areas.map((a) => `${a.area} ${a.times}`).join(', ')]
    .filter(Boolean)
    .join(' · ')

export const missedLine = (d: Pick<Ideas, 'missed' | 'entries'>): string | null =>
  d.missed === 0 ? null : `Bestie didn’t recognise ${d.missed} of ${d.entries} ${d.entries === 1 ? 'entry' : 'entries'}. Nobody can read those.`
