/**
 * The sign-in code (DEC-038). The sign-in email carries a code as well as the link, because an Oriri
 * added to the iPhone Home Screen keeps its own storage: the link opens in Safari, not in the app.
 * Supabase sends 6 digits by default and can be set to up to 8, so 6 to 8 digits are accepted.
 */
export const cleanCode = (s: string): string => s.replace(/\D/g, '').slice(0, 8)
export const codeReady = (s: string): boolean => /^\d{6,8}$/.test(s)
