/**
 * Everything her invite card says (DEC-032), in Ren's voice: short, plain, warm, no codes on screen.
 * Pure: no React, no I/O.
 */

/** How many friends joined through her link. Never names. */
export function joinedLine(n: number): string {
  if (n === 0) return 'No one has joined yet. Your link is ready whenever you are.'
  if (n === 1) return 'One friend has joined through you.'
  return `${n} friends have joined through you.`
}

export const INVITE_COPY = {
  heading: 'Bring a friend',
  intro: 'Know someone who’d love Bestie? Send her your link. When she joins, you’ll see it here.',
  share: 'Share your link',
  shareTitle: 'Come try Bestie with me',
  shareText: 'I’ve been planning my days with Bestie on Oriri. Come try it with me:',
  copied: 'Link copied. Paste it wherever you like.',
  copyFallback: (link: string) => `Here’s your link to share: ${link}`,
  newLink: 'Get a new link',
  confirmNew: 'Get new link',
  making: 'Making your new link…',
  keep: 'Keep this one',
  resetFailed: 'We couldn’t make a new link just now. Your current one still works, so try again in a moment.',
} as const

export const RESET_WARNING = 'Want a fresh link? Your current one will stop working, but every friend who’s already joined still counts.'
