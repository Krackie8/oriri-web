/** The Day plan's sticky footer: its status line. */

/**
 * What the footer says, from how many picks are ticked, whether her Wrap-up is open,
 * and whether she is a Member (only Members wrap up their day). A day for one Pillar keeps its order in the Wrap-up,
 * so nothing there "comes first".
 */
export function dayFooterStatus(done: number, total: number, wrapUp: boolean, isMember: boolean, onePillar = false): string {
  if (wrapUp && !onePillar) return 'What’s still open comes first.';
  if (done <= 0) return 'Tick what you did. Bestie learns from your ticks.';
  if (done >= total) return `${total === 1 ? 'Done for today.' : `All ${total} done.`} ${isMember && !wrapUp ? 'Wrap up your day when you’re ready.' : 'Bestie learns from your ticks.'}`;
  return `${done} of ${total} done. Bestie learns from your ticks.`;
}
