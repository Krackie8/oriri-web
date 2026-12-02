/** The Day plan's sticky footer: its status line and the room the page leaves for it. */

/**
 * Bottom padding (px) the Day plan needs so its last card clears the footer bar
 * (status line plus a 44px button row, about 120px) above the 64px tab bar.
 */
export const FOOTER_SPACER_PX = 132;

/** What the footer says, from how many picks are ticked and whether her Wrap-up is open. */
export function dayFooterStatus(done: number, total: number, wrapUp: boolean): string {
  if (wrapUp) return 'What’s still open comes first.';
  if (done <= 0) return 'Tick what you did. Bestie learns from your ticks.';
  if (done >= total) return `All ${total} done. Wrap up your day when you’re ready.`;
  return `${done} of ${total} done. Bestie learns from your ticks.`;
}
