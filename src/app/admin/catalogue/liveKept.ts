/**
 * Each place's live Google answer, kept in memory for as long as Admin stays open on the same
 * signed-in session, so leaving the Catalogue screen and coming back asks Google nothing again.
 * Keyed by the session counter: when it changes (signed out, signed in again) everything is dropped.
 * Memory only; nothing goes to browser storage.
 */
import type { Live } from '../../wellness/functionClient/admin'

let forGen: number | null = null
const kept = new Map<string, Promise<Live>>()

/** The kept answers for this session; a different session counter empties them first. */
export function keptLive(gen: number): Map<string, Promise<Live>> {
  if (forGen !== gen) {
    kept.clear()
    forGen = gen
  }
  return kept
}
