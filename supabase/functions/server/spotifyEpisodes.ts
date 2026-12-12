/**
 * Spotify's episode list, made safe to show. Spotify sends `null` for an episode it can't show
 * (unpublished, or not available in the market asked for), and reading one used to fail the whole list.
 * Pure: no Deno or network code here, so vitest drives it.
 */
export interface Episode {
  id: string
  title: string
  description: string
  audioUrl: string
  imageUrl: string
  duration: number
  publishedDate: string
  platform: 'spotify'
  platformEpisodeId: string
  platformUrl: string
  isExplicit: boolean
  category: string
}

/** The episodes Spotify could show, in its order. */
export const playable = (items: unknown): any[] => (Array.isArray(items) ? items.filter((e) => e?.id) : [])

export const toEpisodes = (items: unknown): Episode[] =>
  playable(items).map((e) => ({
    id: `spotify_${e.id}`,
    title: e.name ?? '',
    description: e.description?.replace(/<[^>]*>/g, '').trim() || '',
    audioUrl: e.audio_preview_url || '', // Spotify only gives 30-second previews
    imageUrl: e.images?.[0]?.url || '',
    duration: Math.floor((e.duration_ms ?? 0) / 1000),
    publishedDate: e.release_date,
    platform: 'spotify',
    platformEpisodeId: e.id,
    platformUrl: e.external_urls?.spotify || `https://open.spotify.com/episode/${e.id}`,
    isExplicit: !!e.explicit,
    category: 'General',
  }))

export interface EpisodeCache {
  get(): Promise<Episode[] | null | undefined>
  set(episodes: Episode[]): Promise<void>
}

const sameList = (a: Episode[], b: Episode[]) =>
  a.length === b.length && a.every((e, i) => e.id === b[i].id && e.title === b[i].title && e.imageUrl === b[i].imageUrl)

/** A fresh list, saved when it changed; the last good one when Spotify fails or sends nothing. */
export async function withLastGood(load: () => Promise<Episode[]>, cache: EpisodeCache): Promise<{ episodes: Episode[]; stale: boolean }> {
  const saved = await cache.get().catch((e) => {
    console.log(`[Spotify API] Could not read the saved episodes: ${e}`)
    return null
  })
  const lastGood = Array.isArray(saved) && saved.length ? saved : null
  try {
    const episodes = await load()
    if (!episodes.length && lastGood) return { episodes: lastGood, stale: true }
    if (episodes.length && !(lastGood && sameList(episodes, lastGood)))
      await cache.set(episodes).catch((e) => console.log(`[Spotify API] Could not save the episodes: ${e}`))
    return { episodes, stale: false }
  } catch (e) {
    if (!lastGood) throw e
    console.error('[Spotify API] Serving the last good episodes:', e)
    return { episodes: lastGood, stale: true }
  }
}
