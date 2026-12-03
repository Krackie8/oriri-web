/**
 * The morning reminder (DEC-038): what this browser can do, when the Day screen asks, and the words.
 * Pure, so vitest drives it; reminders.ts does the browser work.
 */

/** ready: this browser can take push. install: an iPhone that needs Oriri on its Home Screen first. */
export type PushSupport = 'ready' | 'install' | 'unsupported'

export interface BrowserEnv {
  hasServiceWorker: boolean
  hasPush: boolean
  hasNotification: boolean
  /** Opened from the Home Screen (display-mode: standalone, or navigator.standalone on iPhone). */
  standalone: boolean
  /** iPhone or iPad, where push works only from the Home Screen. */
  ios: boolean
}

export function pushSupport(e: BrowserEnv): PushSupport {
  if (e.ios && !e.standalone) return 'install'
  return e.hasServiceWorker && e.hasPush && e.hasNotification ? 'ready' : 'unsupported'
}

/** iPadOS reports itself as a Mac, so a touch Mac counts as iOS. */
export const isIos = (userAgent: string, maxTouchPoints: number): boolean =>
  /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)

/** "Not now" keeps the ask away for this many days on this browser. */
export const NOT_NOW_DAYS = 14
export const NOT_NOW_KEY = 'oriri.reminders.notNow'

export function notNowActive(savedAt: string | null, now: Date): boolean {
  if (!savedAt) return false
  const t = Date.parse(savedAt)
  return Number.isFinite(t) && now.getTime() - t < NOT_NOW_DAYS * 86_400_000
}

export function askShows(i: { support: PushSupport; on: boolean; notNow: boolean; blocked: boolean }): boolean {
  return i.support !== 'unsupported' && !i.on && !i.notNow && !i.blocked
}

/** A base64url VAPID key as the bytes pushManager.subscribe wants. */
export function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (base64url.length % 4)) % 4)
  const b64 = (base64url + pad).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(b64)
  const out = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

export const REMINDER_ASK = {
  title: 'Remind me each morning?',
  line: 'At 7:30 am, a line from Ren and your day ready to plan. Never on days you have already checked in.',
  yes: 'Yes, remind me',
  no: 'Not now',
  on: 'Done. See you at 7:30 am.',
  blocked: 'Notifications are switched off for Oriri in this browser. You can turn them on in its settings.',
  failed: 'Bestie could not turn on reminders. Please try again in a moment.',
  after: 'You can change this any time in your Profile.',
} as const

export const INSTALL_GUIDE = {
  title: 'Add Oriri to your Home Screen',
  steps: [
    'Tap the Share button at the bottom of Safari.',
    'Tap Add to Home Screen, then Add.',
    'Open Oriri from your Home Screen, sign in, and turn on your morning reminder.',
  ],
  why: 'On iPhone, reminders only work from the Home Screen.',
} as const

export const REMINDER_SWITCH = {
  title: 'Morning reminder',
  line: 'A line from Ren at 7:30 am on this phone.',
} as const
