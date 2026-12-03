import { beforeEach, describe, expect, it, vi } from 'vitest'
import { canPromptNow, catchInstallPrompt, promptInstall, resetForTest } from './installPrompt'

function fakeInstallEvent() {
  return {
    preventDefault: vi.fn(),
    prompt: vi.fn(),
    userChoice: Promise.resolve({ outcome: 'accepted' as const }),
  }
}

function setup() {
  const win = new EventTarget()
  catchInstallPrompt(win as unknown as Window)
  return win
}

function fire(win: EventTarget, type: string, extra: object = {}) {
  const ev = Object.assign(new Event(type), extra)
  win.dispatchEvent(ev)
  return ev
}

describe('installPrompt', () => {
  beforeEach(() => resetForTest())

  it('is unavailable before any event', async () => {
    setup()
    expect(canPromptNow()).toBe(false)
    expect(await promptInstall()).toBe('unavailable')
  })

  it('keeps the event after beforeinstallprompt and prevents the default', () => {
    const win = setup()
    const fake = fakeInstallEvent()
    fire(win, 'beforeinstallprompt', fake)
    expect(fake.preventDefault).toHaveBeenCalled()
    expect(canPromptNow()).toBe(true)
  })

  it('prompts once, resolves accepted, then clears the event', async () => {
    const win = setup()
    const fake = fakeInstallEvent()
    fire(win, 'beforeinstallprompt', fake)
    expect(await promptInstall()).toBe('accepted')
    expect(fake.prompt).toHaveBeenCalledTimes(1)
    expect(canPromptNow()).toBe(false)
  })

  it('clears the event after appinstalled', () => {
    const win = setup()
    fire(win, 'beforeinstallprompt', fakeInstallEvent())
    fire(win, 'appinstalled')
    expect(canPromptNow()).toBe(false)
  })

  it('prompts only once when promptInstall is called twice at the same time', async () => {
    const win = setup()
    const fake = fakeInstallEvent()
    fire(win, 'beforeinstallprompt', fake)
    const first = promptInstall()
    const second = promptInstall()
    expect(await second).toBe('unavailable')
    expect(await first).toBe('accepted')
    expect(fake.prompt).toHaveBeenCalledTimes(1)
  })
})
