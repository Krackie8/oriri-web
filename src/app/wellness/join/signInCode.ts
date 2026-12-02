/**
 * The sign-in code (DEC-038). The sign-in email carries a code as well as the link, because an Oriri
 * added to the iPhone Home Screen keeps its own storage: the link opens in Safari, not in the app.
 * Supabase sends 6 digits by default and can be set to up to 8, so 6 to 8 digits are accepted.
 */
export const cleanCode = (s: string): string => s.replace(/\D/g, '').slice(0, 8)
export const codeReady = (s: string): boolean => /^\d{6,8}$/.test(s)

/**
 * The words on Join. In the Home Screen app the email's link can't sign her in (iPhone opens every email
 * link in Safari, which has its own storage), so there the code is the way in and the screen says so.
 */
export function signInCopy(standalone: boolean) {
  return standalone
    ? {
        emailLabel: 'Or get a sign-in code by email',
        send: 'Email me a code',
        sent: (email: string) => `We sent a code to ${email}. Type it here to sign in to this app.`,
        linkNote: 'The link in the email opens in Safari, not here, so use the code.',
      }
    : {
        emailLabel: 'Or get a sign-in link by email',
        send: 'Email me a link',
        sent: (email: string) => `We sent a sign-in email to ${email}. Open its link on this phone, or type its code here.`,
        linkNote: null,
      }
}

/** Opened from the Home Screen (display-mode: standalone, or navigator.standalone on iPhone). */
export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false
  const nav = navigator as Navigator & { standalone?: boolean }
  return window.matchMedia?.('(display-mode: standalone)').matches === true || nav.standalone === true
}
