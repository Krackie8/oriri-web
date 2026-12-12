/** The Profile's main button: her Day plan when she has one today, the Check-in when she doesn't. */
import type { TodayOutcome } from '../functionClient'
import type { Result } from '../functionClient/types'

/** Until it loads, or if it can't, the Bestie tab: it finds her plan or starts the Check-in itself. */
export function planLink(today: Result<TodayOutcome> | null): { label: string; to: string } {
  if (!today?.ok) return { label: 'Today’s plan', to: '/bestie' }
  return today.data.outcome === 'planned' ? { label: 'Today’s plan', to: '/plan/day' } : { label: 'Plan my day', to: '/plan/inputs' }
}
