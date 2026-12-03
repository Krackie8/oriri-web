/** Where the Stepsisters meetups live: a section on Home. */
export const MEETUPS_PATH = '/#stepsisters'

/** Path that opens one event on Home with its details showing. */
export function eventSharePath(id: string): string {
  return `/?event=${encodeURIComponent(id)}#stepsisters`
}

/**
 * Old meetup links pointed at /bestie (`/bestie#stepsisters`, `/bestie?event=<id>#stepsisters`). /bestie is
 * the planner now, so those go to Home; the whole search is kept so campaign tags survive. Null: stay on /bestie.
 */
export function meetupForward(search: string, hash: string): string | null {
  const wantsMeetups = hash === '#stepsisters' || new URLSearchParams(search).has('event')
  return wantsMeetups ? `/${search}#stepsisters` : null
}
