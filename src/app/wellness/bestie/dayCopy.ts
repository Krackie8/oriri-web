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
        tracker: 'Bestie learns from what you swap and skip to plan better.',
        learnsIntro: 'This is day 1. Bestie learns from what you swap and skip.',
      }
    : {
        badge: 'Free day',
        lockedTitle: (day: string) => `${day} is coming`,
        lockedBody: 'Bestie plans one day at a time. Join free and she plans a new one each morning.',
        showJoin: true,
        tracker: 'Saved on this device. Join free and Bestie learns from it to plan better.',
        learnsIntro: 'This is day 1. Join free and every tick teaches Bestie what works for you.',
      }
}
