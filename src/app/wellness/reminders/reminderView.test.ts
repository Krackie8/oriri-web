import { describe, expect, it } from 'vitest'
import { askShows, INSTALL_GUIDE, isIos, keyBytes, notNowActive, NOT_NOW_DAYS, pushSupport, REMINDER_ASK, REMINDER_SWITCH, type BrowserEnv } from './reminderView'

const env = (o: Partial<BrowserEnv> = {}): BrowserEnv => ({ hasServiceWorker: true, hasPush: true, hasNotification: true, standalone: false, ios: false, ...o })

describe('pushSupport', () => {
  it('a desktop or Android browser with push is ready', () => expect(pushSupport(env())).toBe('ready'))
  it('an iPhone in Safari needs the Home Screen first', () => expect(pushSupport(env({ ios: true, hasPush: false }))).toBe('install'))
  it('an iPhone opened from the Home Screen is ready', () => expect(pushSupport(env({ ios: true, standalone: true }))).toBe('ready'))
  it('an old iPhone from the Home Screen without push is unsupported', () =>
    expect(pushSupport(env({ ios: true, standalone: true, hasPush: false }))).toBe('unsupported'))
  it('a browser without push is unsupported', () => expect(pushSupport(env({ hasPush: false }))).toBe('unsupported'))
})

describe('isIos', () => {
  it.each([
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X)', 5, true],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5, true], // iPadOS
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0, false],
    ['Mozilla/5.0 (Linux; Android 14)', 5, false],
  ])('%s, %i touch points', (ua, touch, ios) => expect(isIos(ua, touch)).toBe(ios))
})

describe('notNowActive', () => {
  const now = new Date('2026-12-20T08:00:00Z')
  it('nothing saved', () => expect(notNowActive(null, now)).toBe(false))
  it('within the window', () => expect(notNowActive('2026-12-10T08:00:00Z', now)).toBe(true))
  it(`after ${NOT_NOW_DAYS} days it asks again`, () => expect(notNowActive('2026-12-06T08:00:00Z', now)).toBe(false))
  it('junk is ignored', () => expect(notNowActive('soon', now)).toBe(false))
})

describe('askShows', () => {
  const base = { support: 'ready' as const, on: false, notNow: false, blocked: false }
  it('shows when nothing stops it', () => expect(askShows(base)).toBe(true))
  it('shows the Home Screen guide on an iPhone in Safari', () => expect(askShows({ ...base, support: 'install' })).toBe(true))
  it.each([
    ['unsupported', { support: 'unsupported' as const }],
    ['already on', { on: true }],
    ['not now', { notNow: true }],
    ['blocked in the browser', { blocked: true }],
  ])('hides when %s', (_n, o) => expect(askShows({ ...base, ...o })).toBe(false))
})

describe('keyBytes', () => {
  it('decodes base64url without padding', () => {
    expect(Array.from(keyBytes('AQID-_8'))).toEqual([1, 2, 3, 251, 255])
  })
})

describe('copy', () => {
  const all = [...Object.values(REMINDER_ASK), ...INSTALL_GUIDE.steps, INSTALL_GUIDE.title, INSTALL_GUIDE.why, ...Object.values(REMINDER_SWITCH)]
  it('names no city', () => {
    for (const s of all) expect(s).not.toMatch(/Dubai|Abu Dhabi/i)
  })
  it('writes the time locally, like "7:30 am"', () => {
    expect(REMINDER_ASK.line).toContain('7:30 am')
    for (const s of all) expect(s).not.toMatch(/07:30/)
  })
})
