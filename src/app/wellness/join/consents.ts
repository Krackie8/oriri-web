/**
 * The two boxes a Member ticks when she Joins (DEC-029, approved by Khairul 2026-11-30).
 * The details (where her data is stored, what each box covers) live in the terms and privacy notice.
 * If either line changes, change CONSENT_VERSION in supabase/functions/server/join.ts too.
 * Marketing is not asked here: it is asked once, later (MarketingAsk), so "not asked yet" stays trackable.
 */
import type { ConsentPurpose } from '../functionClient'

export interface JoinBox {
  key: 'terms' | 'bestie'
  required: boolean
  label: string
}

export const JOIN_BOXES: JoinBox[] = [
  { key: 'terms', required: true, label: 'I agree to Oriri’s terms and privacy notice.' },
  { key: 'bestie', required: false, label: 'Make Bestie mine: keep my Check-ins and learn what I love.' },
]

/** What "Make Bestie mine" records, on together or off together (BESTIE_PURPOSES in join.ts; a test holds them equal). */
export const BESTIE_COVERS: readonly ConsentPurpose[] = ['location', 'wellness_signals', 'personalisation', 'push']
