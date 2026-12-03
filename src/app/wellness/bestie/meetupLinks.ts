/** Where the Stepsisters meetups live: a section on Home. */
export const MEETUPS_PATH = '/#stepsisters'

/** Path that opens one event on Home with its details showing. */
export function eventSharePath(id: string): string {
  return `/?event=${encodeURIComponent(id)}#stepsisters`
}
