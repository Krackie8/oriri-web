/**
 * The morning reminder in the browser (DEC-038): register /sw.js, ask for notifications, subscribe with
 * Oriri's public key, and tell the Member function. Every step that can fail returns a word, never throws.
 */
import { functionClient } from '../functionClient'
import { isIos, keyBytes, pushSupport, type PushSupport } from './reminderView'

/** Opened from the Home Screen: display-mode standalone, or navigator.standalone on iPhone. */
export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false
  const nav = navigator as Navigator & { standalone?: boolean }
  return window.matchMedia?.('(display-mode: standalone)').matches === true || nav.standalone === true
}

export function support(): PushSupport {
  if (typeof window === 'undefined') return 'unsupported'
  return pushSupport({
    hasServiceWorker: 'serviceWorker' in navigator,
    hasPush: 'PushManager' in window,
    hasNotification: 'Notification' in window,
    standalone: isStandalone(),
    ios: isIos(navigator.userAgent, navigator.maxTouchPoints ?? 0),
  })
}

/** Notifications are refused for this site in the browser's settings. */
export const blocked = (): boolean => typeof Notification !== 'undefined' && Notification.permission === 'denied'

async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null
  return (await navigator.serviceWorker.getRegistration('/')) ?? null
}

/** This browser's subscription, if reminders are on here. */
export async function currentSubscription(): Promise<PushSubscription | null> {
  try {
    const reg = await registration()
    return reg ? await reg.pushManager.getSubscription() : null
  } catch {
    return null
  }
}

export type TurnOnResult = 'on' | 'blocked' | 'failed'

/** Call straight from a tap: iPhone only shows the permission prompt for a user gesture. */
export async function turnOn(): Promise<TurnOnResult> {
  try {
    const permission = await Notification.requestPermission()
    if (permission !== 'granted') return permission === 'denied' ? 'blocked' : 'failed'
    const key = await functionClient.member.reminderKey()
    if (!key.ok) return 'failed'
    const reg = (await registration()) ?? (await navigator.serviceWorker.register('/sw.js', { scope: '/' }))
    await navigator.serviceWorker.ready
    const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key.data) }))
    const json = sub.toJSON()
    if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) return 'failed'
    const r = await functionClient.member.remindersOn({ endpoint: json.endpoint, keys: { p256dh: json.keys.p256dh, auth: json.keys.auth } })
    return r.ok && r.data.outcome === 'on' ? 'on' : 'failed'
  } catch (e) {
    console.warn('reminders: could not turn on', e)
    return 'failed'
  }
}

/** Off on this browser: unsubscribe here and tell the Member function. */
export async function turnOff(): Promise<boolean> {
  try {
    const sub = await currentSubscription()
    const endpoint = sub?.endpoint
    if (sub) await sub.unsubscribe()
    if (!endpoint) return true
    const r = await functionClient.member.remindersOff(endpoint)
    return r.ok
  } catch (e) {
    console.warn('reminders: could not turn off', e)
    return false
  }
}
