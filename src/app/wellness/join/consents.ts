/**
 * The two boxes a Member ticks when she Joins (DEC-029, approved by Khairul 2026-11-30).
 * The details (where her data is stored, what each box covers) live in the terms and privacy notice.
 * If any consent wording changes, change CONSENT_VERSION here and in supabase/functions/server/join.ts.
 * Marketing is not asked here: it is asked once, later (MarketingAsk), so "not asked yet" stays trackable.
 */
import type { ConsentPurpose } from '../functionClient'

/** The version of the wording this app shows. It goes with every Consent she gives or refuses. */
export const CONSENT_VERSION = '2026-12-25'

export interface JoinBox {
  key: 'terms' | 'bestie'
  required: boolean
  label: string
}

export const JOIN_BOXES: JoinBox[] = [
  { key: 'terms', required: true, label: 'I agree to Oriri’s terms and privacy notice.' },
  { key: 'bestie', required: false, label: 'Make Bestie mine: learn what I love from my Check-ins.' },
]

/** What "Make Bestie mine" records, on together or off together (BESTIE_PURPOSES in join.ts; a test holds them equal). */
export const BESTIE_COVERS: readonly ConsentPurpose[] = ['location', 'wellness_signals', 'personalisation', 'push']
