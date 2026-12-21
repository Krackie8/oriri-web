/**
 * What Bestie says back when she taps the heart or a face (DEC-068). It promises only what happens next:
 * - `learns`: a Member whose Bestie may learn from her ("Make Bestie mine" is on).
 * - `saved`: a Member who has not said yes to that; it is kept, not learned from.
 * - `visitor`: kept on her device only.
 */
import type { Feel } from '../functionClient/bestie'

const LEARNED: Record<Feel, string> = {
  loved: 'Noted. Bestie will plan more like this.',
  ok: 'Noted. Bestie keeps it in the mix.',
  skip: 'Noted. Bestie will leave this one out for a month.',
}

export function feelNote(feel: Feel | null, who: 'learns' | 'saved' | 'visitor'): string {
  if (!feel) return ''
  if (who === 'learns') return LEARNED[feel]
  if (who === 'saved') return 'Saved. Turn on "Make Bestie mine" in your Profile and Bestie will learn from it.'
  return 'Noted on this phone. Join free and Bestie can learn what you love.'
}
