import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { describe, expect, it } from 'vitest'

/** Loads public/sw.js into a fake worker scope and returns its listeners and what it did. */
function loadWorker(opts: { cacheKeys?: string[]; tabs?: { url: string }[] } = {}) {
  const listeners: Record<string, (e: any) => void> = {}
  const shown: { title: string; options: any }[] = []
  const opened: string[] = []
  const navigated: string[] = []
  const deleted: string[] = []
  let unregistered = false
  const tabs = (opts.tabs ?? []).map((t) => ({ ...t, focus: async () => {}, navigate: async (u: string) => void navigated.push(u) }))
  const self: any = {
    location: { origin: 'https://www.oriri.me' },
    addEventListener: (type: string, fn: (e: any) => void) => (listeners[type] = fn),
    skipWaiting: () => {},
    registration: {
      showNotification: async (title: string, options: any) => void shown.push({ title, options }),
      unregister: async () => void (unregistered = true),
    },
    clients: { claim: async () => {}, matchAll: async () => tabs, openWindow: async (u: string) => void opened.push(u) },
  }
  const caches = { keys: async () => opts.cacheKeys ?? [], delete: async (k: string) => void deleted.push(k) }
  runInNewContext(readFileSync('public/sw.js', 'utf8'), { self, caches, URL })
  const fire = async (type: string, event: any) => {
    let p: Promise<unknown> = Promise.resolve()
    listeners[type]({ ...event, waitUntil: (x: Promise<unknown>) => (p = x) })
    await p
  }
  return { listeners, fire, shown, opened, navigated, deleted, isUnregistered: () => unregistered }
}

const pushEvent = (data: unknown) => ({ data: { json: () => (typeof data === 'string' ? JSON.parse(data) : data) } })

describe('public/sw.js', () => {
  it('has no fetch handler, so it never serves anything from a cache', () => {
    expect(loadWorker().listeners.fetch).toBeUndefined()
  })

  it('on activate deletes old caches, stays registered, and reloads tabs only when it found old caches', async () => {
    const withOld = loadWorker({ cacheKeys: ['v1'], tabs: [{ url: 'https://www.oriri.me/plan/day' }] })
    await withOld.fire('activate', {})
    expect(withOld.deleted).toEqual(['v1'])
    expect(withOld.navigated).toEqual(['https://www.oriri.me/plan/day'])
    expect(withOld.isUnregistered()).toBe(false)

    const clean = loadWorker({ tabs: [{ url: 'https://www.oriri.me/plan/day' }] })
    await clean.fire('activate', {})
    expect(clean.navigated).toEqual([])
  })

  it('shows the morning message', async () => {
    const w = loadWorker()
    await w.fire('push', pushEvent({ title: 'Your day is ready', body: 'Slow mornings count too.', url: '/plan' }))
    expect(w.shown).toEqual([{ title: 'Your day is ready', options: { body: 'Slow mornings count too.', icon: '/icon-512.png', tag: 'oriri-morning', data: { url: '/plan' } } }])
  })

  it('a broken or off-site message still shows safely and opens only Oriri', async () => {
    const w = loadWorker()
    await w.fire('push', { data: { json: () => { throw new Error('not json') } } })
    await w.fire('push', pushEvent({ title: 'x', url: 'https://evil.example.test/' }))
    await w.fire('push', pushEvent({ title: 'y', url: '//evil.example.test/' }))
    expect(w.shown.map((s) => [s.title, s.options.data.url])).toEqual([['Oriri', '/plan'], ['x', '/plan'], ['y', '/plan']])
  })

  it('a tap focuses an open Oriri tab, or opens one', async () => {
    const open = loadWorker({ tabs: [{ url: 'https://www.oriri.me/profile' }] })
    await open.fire('notificationclick', { notification: { close: () => {}, data: { url: '/plan' } } })
    expect(open.navigated).toEqual(['/plan'])

    const none = loadWorker()
    await none.fire('notificationclick', { notification: { close: () => {}, data: { url: '/plan' } } })
    expect(none.opened).toEqual(['/plan'])
  })
})
