/**
 * Oriri has no password sign-in. When the old app needs someone signed in, it sends them to a page that
 * signs in with an email link: the team to /admin, everyone else to /join (which also offers Google).
 */
export function signInPathFor(pathname: string): '/admin' | '/join' {
  return pathname === '/admin' || pathname.startsWith('/admin/') ? '/admin' : '/join'
}

/** Leave the old app for the sign-in page that fits where the person is. */
export function goToSignIn(): void {
  window.location.assign(signInPathFor(window.location.pathname))
}
