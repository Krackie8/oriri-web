/** Pure view helpers for Ren's intake and trusted-lane screens (Add a place, Queue, Went in without you). */
import { DUBAI_AREAS } from '../../wellness/content'
import type { IntakeAnswer } from '../../wellness/functionClient/admin'

export const ADD_COPY = {
  title: 'Add a place',
  hint: "We'll look it up tomorrow morning.",
  button: 'Add',
  queued: "Added. We'll look it up tomorrow morning.",
  duplicate: 'We already have that one.',
} as const

export const WENT_IN = {
  title: 'Went in without you',
  empty: 'Nothing has gone in without you lately.',
  switchLabel: 'Goes in without review',
} as const

/** A trusted-slug switch's label: the activity's name ("Hot class"), or its slug when it has none. */
export const slugName = (s: { slug: string; title: string | null }): string => s.title?.trim() || s.slug

/** A went-in place's activity, named from the switches on the same screen; its slug until they load. */
export const placeSlugName = (slug: string, switches: { slug: string; title: string | null }[] | null): string => {
  const s = switches?.find((x) => x.slug === slug)
  return s ? slugName(s) : slug
}

/** The Catalogue list with nothing waiting: the intake runs every morning at 05:00 Dubai. */
export const EMPTY_REVIEW = 'Nothing to review. Bestie looks for new places every morning.'

export const NOT_ON_GOOGLE = "Not on Google: check the venue's own site"

/** "removed 2 of the last 10": how many of the places a slug let in she then took out. */
export const removedLine = (removed30d: number, trusted30d: number): string => `removed ${removed30d} of the last ${trusted30d}`

/** Every Home area, then 'Dubai (other)' for a venue outside them. Never 'Somewhere else'. */
export const areaOptions = (): string[] => [...DUBAI_AREAS.filter((a) => a !== 'Somewhere else'), 'Dubai (other)']

/** A place that isn't from Google has no live Google answer: say so, and never ask /live. */
export const liveMode = (p: { source: string }): 'google' | 'notOnGoogle' => (p.source === 'google' ? 'google' : 'notOnGoogle')

export const intakeAnswer = (a: IntakeAnswer): string => (a === 'duplicate' ? ADD_COPY.duplicate : ADD_COPY.queued)

const ROUTES: Record<string, string> = { ren: 'You', member: 'A Member', overture: 'Overture' }
export const routeWord = (route: string): string => ROUTES[route] ?? route

const STATES: Record<string, string> = {
  queued: 'Waiting for tomorrow morning',
  taken: 'Being looked up',
  done: 'Looked up',
  dropped: 'Dropped',
  failed: "Couldn't be read",
}
export const stateWord = (state: string): string => STATES[state] ?? state

/** The queue's counts as short plain lines, "You: 2 waiting for tomorrow morning". Only Ren's and Members' routes. */
export function queueLines(counts: { route: string; state: string; n: number }[]): string[] {
  return counts.filter((c) => c.route === 'ren' || c.route === 'member').map((c) => `${routeWord(c.route)}: ${c.n} ${stateWord(c.state).toLowerCase()}`)
}
