import { useSyncExternalStore } from 'react'
import { INSTALL_DONE_KEY } from './installView'

// Chrome fires `beforeinstallprompt` once, early. We keep the event so the install
// card can show Chrome's real install dialog later, when the user taps the button.

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void> | void
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export type InstallPromptResult = 'accepted' | 'dismissed' | 'unavailable'

let kept: InstallPromptEvent | null = null
const listeners = new Set<() => void>()
let detach: (() => void) | null = null

function setKept(next: InstallPromptEvent | null) {
  kept = next
  listeners.forEach((l) => l())
}

function rememberInstall() {
  try {
    localStorage.setItem(INSTALL_DONE_KEY, '1')
  } catch {
    // Private mode can throw; the card just keeps showing.
  }
}

export function readInstalled(): boolean {
  try {
    return localStorage.getItem(INSTALL_DONE_KEY) === '1'
  } catch {
    return false
  }
}

export function catchInstallPrompt(target: Window = window): void {
  detach?.()

  const onPrompt = (e: Event) => {
    e.preventDefault()
    setKept(e as InstallPromptEvent)
  }
  const onInstalled = () => {
    rememberInstall()
    setKept(null)
  }

  target.addEventListener('beforeinstallprompt', onPrompt)
  target.addEventListener('appinstalled', onInstalled)
  detach = () => {
    target.removeEventListener('beforeinstallprompt', onPrompt)
    target.removeEventListener('appinstalled', onInstalled)
  }
}

export function canPromptNow(): boolean {
  return kept !== null
}

export async function promptInstall(): Promise<InstallPromptResult> {
  const event = kept
  if (!event) return 'unavailable'
  // Clear first: Chrome throws InvalidStateError if prompt() is called twice on one event.
  setKept(null)
  await event.prompt()
  const { outcome } = await event.userChoice
  if (outcome === 'accepted') rememberInstall()
  return outcome
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useInstallPrompt(): { canPrompt: boolean; promptInstall: typeof promptInstall } {
  const canPrompt = useSyncExternalStore(subscribe, canPromptNow, () => false)
  return { canPrompt, promptInstall }
}

export function resetForTest(): void {
  detach?.()
  detach = null
  kept = null
  listeners.clear()
}
