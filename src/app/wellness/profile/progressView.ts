/** What the Profile and the Day screen say about Levels and Status (#73, DEC-011). Pure: no React, no I/O. */
import { joinNames, PILLAR_NAME } from '../bestie/focus'
import type { PillarNumbers, Progress, ProfileOutcome } from '../functionClient'
import type { NextTier } from '../functionClient/bestie'
import type { Result } from '../functionClient/types'

export const PILLAR_LABEL = PILLAR_NAME
type Pillar = keyof typeof PILLAR_LABEL

/** Clockwise from the top. */
export const CHART_AXES: Pillar[] = ['move', 'meal', 'mindset', 'meet_up']

/** The polygon for a set of Levels, in a square of side 2·r centred at (r, r). Level 10 reaches the edge. */
export function chartPoints(levels: PillarNumbers, r: number): string {
  return CHART_AXES.map((p, i) => {
    const v = Math.min(10, Math.max(0, levels[p] ?? 0)) / 10
    const ang = -Math.PI / 2 + (i * Math.PI) / 2
    const x = Math.round((r + r * v * Math.cos(ang)) * 100) / 100
    const y = Math.round((r + r * v * Math.sin(ang)) * 100) / 100
    return `${x},${y}`
  }).join(' ')
}

/** The inline note after a Completion that raised a Level; not a moment. */
export function levelUpLine(levelUps: Progress['levelUps']): string | null {
  if (!levelUps.length) return null
  const [first, ...rest] = levelUps
  const head = `${PILLAR_LABEL[first.pillar]} is now Level ${first.level}`
  if (!rest.length) return `${head}.`
  return `${head}, and ${rest.map((u) => `${PILLAR_LABEL[u.pillar]} Level ${u.level}`).join(', and ')}.`
}

const TIER_NAME: Record<NextTier['tier'], string> = { glowing: 'Glowing', radiant: 'Radiant', iconic: 'Iconic' }

/** What brings her next Status, by her nearest route; null when there is none to show. */
export function nextTierLine(n: NextTier | null): string | null {
  if (!n) return null
  const levels = n.levelsToGo === 1 ? 'Level' : 'Levels'
  const head = `Next: ${TIER_NAME[n.tier]}.`
  if (n.level === null) return `${head} ${n.levelsToGo} more ${levels} in any Pillar.`
  return `${head} Reach Level ${n.level} in ${joinNames(n.pillars)}, ${n.levelsToGo} ${levels} to go.`
}

/** How far along the thin meter under a Level runs: the share of the way to the next Level, 0 to 100. */
export function levelBarPct(points: number, nextAt: number | null): number {
  if (nextAt === null || nextAt <= 0) return 100
  return Math.min(100, Math.max(0, Math.round((100 * points) / nextAt)))
}

export function toNextLine(points: number, nextAt: number | null, level: number): string {
  if (nextAt === null) return 'Top Level'
  const left = Math.max(1, nextAt - points)
  return `${left} point${left === 1 ? '' : 's'} to Level ${level + 1}`
}

/** Share the image through the phone's share sheet when it takes files; otherwise save it. */
export function shareMethod(nav: { canShare?: (d: { files?: File[] }) => boolean }): 'share' | 'download' {
  try {
    return nav.canShare && nav.canShare({ files: [new File([new Uint8Array(1)], 'oriri-status.png', { type: 'image/png' })] }) ? 'share' : 'download'
  } catch {
    return 'download'
  }
}

export function profileScreen(r: Result<ProfileOutcome>): 'member' | 'guest' | 'error' {
  if (!r.ok) return 'error'
  return r.data.outcome === 'profile' ? 'member' : 'guest'
}

/** "a Glowing Nourisher", "an Iconic Balanced". */
export const withArticle = (name: string) => `${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name}`

/**
 * The link sent with a shared Status: Bestie on the live site, tagged so shares show up in analytics.
 * With her invite code it also carries `ref`, so she is credited for who joins (DEC-032). The code is random
 * and names nothing of hers.
 */
export const shareLink = (code?: string) =>
  `https://www.oriri.me/bestie?utm_source=status_share&utm_medium=share&utm_campaign=status${code ? `&ref=${code}` : ''}`

/** The link and words sent with her Profile card (12-19), tagged apart from the Status share. */
export const cardShareLink = (code?: string) =>
  `https://www.oriri.me/bestie?utm_source=profile_card&utm_medium=share&utm_campaign=profile${code ? `&ref=${code}` : ''}`
export const cardShareText = (statusName: string, code?: string) =>
  `I’m ${withArticle(statusName)} on Oriri. Bestie plans my day around my energy, time and budget. Try it free: ${cardShareLink(code)}`

export const shareText = (statusName: string, code?: string) =>
  `I’m now ${withArticle(statusName)} on Oriri. Bestie plans my day around my energy, time and budget. Try it free: ${shareLink(code)}`
