/**
 * Her choices after Join (DEC-029): "Make Bestie mine" and Oriri's marketing emails.
 * Marketing is asked once, after she completes a whole Day plan, and only while it is "not asked yet".
 */
import type { ConsentChoices } from '../functionClient'

export const MARKETING_ASK = {
  title: 'You did your whole day.',
  line: 'Email me Oriri news, events and offers.',
  yes: 'Yes, email me',
  no: 'No thanks',
  after: 'You can change this any time in your Profile.',
} as const

export function marketingAskShows(choices: ConsentChoices | null, items: { done: boolean }[]): boolean {
  return !!choices && choices.marketing === null && items.length > 0 && items.every((i) => i.done)
}

export const marketingWord = (v: boolean | null): 'On' | 'Off' | 'Not asked yet' => (v === null ? 'Not asked yet' : v ? 'On' : 'Off')
