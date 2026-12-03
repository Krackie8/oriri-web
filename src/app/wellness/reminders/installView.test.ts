import { describe, expect, it } from 'vitest'
import { inAppBrowser, INSTALL_CARD, installMode, IOS_STEPS } from './installView'

const IPHONE_SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
const IPHONE_INSTAGRAM = `${IPHONE_SAFARI} Instagram 350.0.0.0`
const IPHONE_FACEBOOK = `${IPHONE_SAFARI} [FBAN/FBIOS;FBAV/450.0]`
const ANDROID_CHROME = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36'
const IPAD_AS_MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15'
const MAC_CHROME = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36'

const base = { maxTouchPoints: 0, standalone: false, canPrompt: false, installed: false }

describe('Android install copy', () => {
  it('uses the current menu wording and its own after line', () => {
    expect(INSTALL_CARD.androidManual).toBe('In your browser menu, tap Install app or Add to Home screen.')
    expect(INSTALL_CARD.afterAndroid).toBe('Then open Oriri from your Home Screen.')
  })
})

describe('installMode', () => {
  it('hides on Android once an install is remembered, prompt or not', () => {
    expect(installMode({ ...base, userAgent: ANDROID_CHROME, installed: true, canPrompt: true })).toBe('hidden')
    expect(installMode({ ...base, userAgent: ANDROID_CHROME, installed: true, canPrompt: false })).toBe('hidden')
  })
  it('keeps guiding iPhone Safari even when the install flag is set', () => {
    expect(installMode({ ...base, userAgent: IPHONE_SAFARI, installed: true })).toBe('ios-guide')
  })
  it('guides iPhone Safari', () => {
    expect(installMode({ ...base, userAgent: IPHONE_SAFARI })).toBe('ios-guide')
  })
  it('guides an iPad that reports as a Mac', () => {
    expect(installMode({ ...base, userAgent: IPAD_AS_MAC, maxTouchPoints: 5 })).toBe('ios-guide')
  })
  it('sends in-app browsers out to Safari or Chrome', () => {
    expect(installMode({ ...base, userAgent: IPHONE_INSTAGRAM })).toBe('in-app')
    expect(installMode({ ...base, userAgent: IPHONE_FACEBOOK })).toBe('in-app')
  })
  it('prompts on Android when the browser offers it, else shows the manual line', () => {
    expect(installMode({ ...base, userAgent: ANDROID_CHROME, canPrompt: true })).toBe('prompt')
    expect(installMode({ ...base, userAgent: ANDROID_CHROME, canPrompt: false })).toBe('android-manual')
  })
  it('hides once installed', () => {
    expect(installMode({ ...base, userAgent: ANDROID_CHROME, standalone: true, canPrompt: true })).toBe('hidden')
    expect(installMode({ ...base, userAgent: IPHONE_SAFARI, standalone: true })).toBe('hidden')
  })
  it('hides on a desktop', () => {
    expect(installMode({ ...base, userAgent: MAC_CHROME })).toBe('hidden')
  })
  it('hides on a desktop even when Chrome offers its install prompt', () => {
    expect(installMode({ ...base, userAgent: MAC_CHROME, canPrompt: true })).toBe('hidden')
  })
})

describe('inAppBrowser', () => {
  it('is false for plain Android Chrome', () => {
    expect(inAppBrowser(ANDROID_CHROME)).toBe(false)
  })
})

describe('copy', () => {
  it('uses no italics or emphasis marks', () => {
    for (const s of [...Object.values(INSTALL_CARD), ...IOS_STEPS]) {
      expect(s).not.toContain('<i>')
      expect(s).not.toContain('<em>')
      expect(s).not.toContain('*')
    }
  })
  it('has five iOS steps, with View More third', () => {
    expect(IOS_STEPS.length).toBe(5)
    expect(IOS_STEPS[2]).toContain('View More')
  })
})
