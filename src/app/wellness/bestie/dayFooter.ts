/** The Day plan's sticky footer: its status line. */

/**
 * What the footer says, from how many picks are ticked, whether her Wrap-up is open,
 * and whether she is a Member (only Members wrap up their day).
 */
export function dayFooterStatus(done: number, total: number, wrapUp: boolean, isMember: boolean): string {
  if (wrapUp) return 'What’s still open comes first.';
  if (done <= 0) return 'Tick what you did. Bestie learns from your ticks.';
  if (done >= total) return `${total === 1 ? 'Done for today.' : `All ${total} done.`} ${isMember ? 'Wrap up your day when you’re ready.' : 'Bestie learns from your ticks.'}`;
  return `${done} of ${total} done. Bestie learns from your ticks.`;
}
