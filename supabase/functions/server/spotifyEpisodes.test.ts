import { describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { playable, toEpisodes, withLastGood, type Episode } from './spotifyEpisodes'

const raw = (id: string, over: Record<string, unknown> = {}) => ({
  id, name: `Episode ${id}`, description: '<p>Hello</p> there', images: [{ url: 'https://img/1' }], duration_ms: 90_500,
  release_date: '2026-11-26', external_urls: { spotify: `https://open.spotify.com/episode/${id}` }, explicit: false, ...over,
})

describe('toEpisodes', () => {
  it('skips an episode Spotify sends as null, and keeps the rest in order', () => {
    expect(toEpisodes([null, raw('a'), undefined, raw('b')]).map((e) => e.platformEpisodeId)).toEqual(['a', 'b'])
  })
  it('keeps the shape the page reads', () => {
    expect(toEpisodes([raw('a')])[0]).toMatchObject({
      id: 'spotify_a', title: 'Episode a', description: 'Hello there', imageUrl: 'https://img/1', duration: 90,
      publishedDate: '2026-11-26', platformUrl: 'https://open.spotify.com/episode/a',
    })
  })
  it('a missing photo, link, description or length does not fail the list', () => {
    const [e] = toEpisodes([raw('a', { images: null, external_urls: null, description: null, duration_ms: null })])
    expect(e).toMatchObject({ imageUrl: '', description: '', duration: 0, platformUrl: 'https://open.spotify.com/episode/a' })
  })
  it('no list at all is an empty list', () => {
    expect(toEpisodes(undefined)).toEqual([])
    expect(playable(null)).toEqual([])
  })
})

describe('withLastGood', () => {
  const list = toEpisodes([raw('a')])
  const cacheOf = (saved: Episode[] | null) => ({ get: vi.fn(async () => saved), set: vi.fn(async () => {}) })

  it('serves and saves a good list', async () => {
    const cache = cacheOf(null)
    expect(await withLastGood(async () => list, cache)).toEqual({ episodes: list, stale: false })
    expect(cache.set).toHaveBeenCalledWith(list)
  })
  it('does not write the same list again', async () => {
    const cache = cacheOf(list)
    await withLastGood(async () => list, cache)
    expect(cache.set).not.toHaveBeenCalled()
  })
  it('serves the last good list when Spotify fails or sends nothing', async () => {
    for (const load of [async () => { throw new Error('down') }, async () => [] as Episode[]]) {
      const cache = cacheOf(list)
      expect(await withLastGood(load, cache)).toEqual({ episodes: list, stale: true })
      expect(cache.set).not.toHaveBeenCalled()
    }
  })
  it('still fails when Spotify fails and nothing was saved', async () => {
    await expect(withLastGood(async () => { throw new Error('down') }, cacheOf(null))).rejects.toThrow('down')
  })
  it('a broken cache never hides a good list', async () => {
    const boom = async () => { throw new Error('kv') }
    expect((await withLastGood(async () => list, { get: boom, set: boom })).episodes).toEqual(list)
  })
})

it('both Spotify readers in the server use it', () => {
  const read = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8')
  expect(read('./index.tsx')).toContain('withLastGood(')
  expect(read('./podcastOrchestrator.ts')).toContain('playable(spotifyEpisodes)')
})
