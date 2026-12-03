import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { INSTALL_DONE_KEY } from './installView'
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
  const store = new Map<string, string>()
  beforeEach(() => {
    resetForTest()
    store.clear()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('remembers the install after appinstalled', () => {
    const win = setup()
    fire(win, 'appinstalled')
    expect(store.get(INSTALL_DONE_KEY)).toBe('1')
  })

  it('remembers the install when promptInstall resolves accepted', async () => {
    const win = setup()
    fire(win, 'beforeinstallprompt', fakeInstallEvent())
    await promptInstall()
    expect(store.get(INSTALL_DONE_KEY)).toBe('1')
  })

  it('does not remember a dismissed prompt', async () => {
    const win = setup()
    fire(win, 'beforeinstallprompt', { ...fakeInstallEvent(), userChoice: Promise.resolve({ outcome: 'dismissed' as const }) })
    await promptInstall()
    expect(store.has(INSTALL_DONE_KEY)).toBe(false)
  })

  it('still works when storage throws', async () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('x') }, setItem: () => { throw new Error('x') } })
    const win = setup()
    expect(() => fire(win, 'appinstalled')).not.toThrow()
  })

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
