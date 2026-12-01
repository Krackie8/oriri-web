/** What her invite card says (DEC-032). Pure: no React, no I/O. */

export function joinedLine(n: number): string {
  if (n === 0) return 'No one has joined through your link yet.'
  if (n === 1) return '1 woman joined through your link.'
  return `${n} women joined through your link.`
}

export const RESET_WARNING = 'Your old link will stop working. Women who already joined stay counted.'
