import { timeInSentence } from './engine'
import { joinNames, type Focus } from './focus'

/**
 * The Day plan's words for who is looking. A Member (signed in and joined) is never told she is on
 * a free day or asked to Join; a visitor on her free day is asked to Join (free, #82).
 */
export function dayCopy(isMember: boolean) {
  return isMember
    ? {
        badge: 'Member',
        lockedTitle: (day: string) => `${day} is coming`,
        lockedBody: 'Bestie plans one day at a time. Check in that morning for a new one.',
        showJoin: false,
        learnsIntro: 'Bestie learns from what you tick, swap and skip.',
      }
    : {
        badge: 'Free day',
        lockedTitle: (day: string) => `${day} is coming`,
        lockedBody: 'Bestie plans one day at a time. Join free and she plans a new one each morning.',
        showJoin: true,
        learnsIntro: 'This is day 1. Join free and, if you say yes, every tick teaches Bestie what works for you.',
      }
}

/** How many days of Oriri the "A planner that learns you" card stays for: its last step is Day 7. */
const LEARNS_DAYS = 7

/**
 * That card's heading, or null when it has nothing left to say. A visitor is always on day 1. A Member's
 * day comes from the server (1 is the day she joined); until it is known, nothing shows.
 */
export function learnsIntro(isMember: boolean, day: number | undefined): string | null {
  if (!isMember) return dayCopy(false).learnsIntro
  if (!day || day > LEARNS_DAYS) return null
  return `This is day ${day}. ${dayCopy(true).learnsIntro}`
}

/** Which of the card's steps she is on: 0 Today, 1 Day 3, 2 Day 7. */
export const learnsStepOn = (day: number) => (day >= 7 ? 2 : day >= 3 ? 1 : 0)

/**
 * "A planner that learns you": only what Bestie does today (#82). No weekly planning and no
 * bestie matching, which are not built. `focus` is empty for a plan made before she could pick one.
 */
export function learnsSteps(energy: string, minutes: number, focus: Focus[]) {
  const time = timeInSentence(minutes)
  const around = `Planned around your ${energy.toLowerCase()} energy`
  return [
    { day: 'Today', text: focus.length ? `${around}, ${time}, with ${joinNames(focus)} as your focus.` : `${around} and ${time}.` },
    { day: 'Day 3', text: 'Notices what you actually tick and what you skip, and how each one felt.' },
    { day: 'Day 7', text: 'Suggests more of what you loved and fewer of the picks you skip.' },
  ]
}
