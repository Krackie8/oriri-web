/**
 * The parts of a card that come live from Google: the photo strip, the map and the reviews.
 * They load after the card; while they do, plain tiles keep their space.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react'
import type { Live, PlaceCard } from '../../wellness/functionClient/admin'
import { NO_PHOTOS_LINE, NO_REVIEWS_LINE, distanceLine, nextMonthStart, pausedLine, photosPausedLine } from '../catalogueView'
import { NOT_ON_GOOGLE } from './intake'
import { ExtLink, PILL, BLUSH, mapsLink, type CardContext } from './shared'

export type LiveState = { kind: 'loading' } | { kind: 'ready'; live: Live }

const NOT_ON_GOOGLE_STATE: LiveState = { kind: 'ready', live: { state: 'notOnGoogle' } }

/**
 * The place's Live answer, from the screen's kept copy when it has one.
 * A place that isn't on Google (`mode` 'notOnGoogle') is never asked about: it answers "notOnGoogle" at once.
 */
export function useLive(ctx: CardContext, placeId: string | null, mode: 'google' | 'notOnGoogle' = 'google'): { state: LiveState; retry: () => void } {
  const [state, setState] = useState<LiveState>(mode === 'google' ? { kind: 'loading' } : NOT_ON_GOOGLE_STATE)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  const ask = useCallback(
    async (again: boolean) => {
      if (!placeId || mode === 'notOnGoogle') return
      setState({ kind: 'loading' })
      const live = await ctx.live(placeId, again)
      if (alive.current && live) setState({ kind: 'ready', live })
    },
    [ctx, placeId, mode],
  )
  useEffect(() => {
    void ask(false)
  }, [ask])
  return { state, retry: () => void ask(true) }
}

export const listingOf = (card: Pick<PlaceCard, 'listingUrl'> | null, s: LiveState): string | null =>
  card?.listingUrl ?? (s.kind === 'ready' && s.live.state === 'live' ? s.live.listingUrl : null)

const Tile = ({ className = '' }: { className?: string }) => <div aria-hidden className={`rounded-2xl bg-wb-stone ${className}`} />

function Note({ children }: { children: React.ReactNode }) {
  return <div className="rounded-2xl border border-wb-sand bg-wb-shell px-5 py-4">{children}</div>
}

export function PhotoStrip({ state, listing, onRetry, website = null }: { state: LiveState; listing: string | null; onRetry: () => void; website?: string | null }) {
  if (state.kind === 'loading') {
    return (
      <div className="grid grid-cols-3 gap-2">
        <Tile className="aspect-square" />
        <Tile className="aspect-square" />
        <Tile className="aspect-square" />
      </div>
    )
  }
  const live = state.live
  const listingLink = listing ? (
    <p className="mt-2">
      <ExtLink href={listing}>Google listing</ExtLink>
    </p>
  ) : null
  switch (live.state) {
    case 'notOnGoogle':
      return (
        <Note>
          <p className="text-base text-wb-soft">{NOT_ON_GOOGLE}</p>
          {website && (
            <p className="mt-2">
              <ExtLink href={website}>Their website</ExtLink>
            </p>
          )}
        </Note>
      )
    case 'notConnected':
      return (
        <Note>
          <p className="text-base text-wb-soft">Photos and reviews show here once Google is connected</p>
          {listingLink}
        </Note>
      )
    case 'unavailable':
      return (
        <Note>
          <p role="alert" className="text-base text-wb-soft">
            Photos and reviews didn't load. Try again.
          </p>
          <button type="button" onClick={onRetry} className={`mt-3 ${PILL}`} style={BLUSH}>
            Try again
          </button>
        </Note>
      )
    case 'paused':
      return (
        <Note>
          <p className="text-base text-wb-soft">{pausedLine(live.until)}</p>
          {listingLink}
        </Note>
      )
    case 'live':
      if (live.photosPaused) {
        return (
          <Note>
            <p className="text-base text-wb-soft">{photosPausedLine(nextMonthStart(new Date()))}</p>
            {listingLink}
          </Note>
        )
      }
      if (live.photos.length === 0) {
        return (
          <Note>
            <p className="text-base text-wb-soft">{NO_PHOTOS_LINE}</p>
            {listingLink}
          </Note>
        )
      }
      return (
        <div>
          <p className="mb-2 text-right text-sm text-wb-taupe">live, from Google</p>
          <ul className="grid grid-cols-3 gap-2">
            {live.photos.map((p) => (
              <li key={p.url} className="min-w-0">
                <img src={p.url} alt="" className="aspect-square w-full rounded-2xl object-cover" />
                {p.by.length > 0 && <p className="mt-1 break-words text-sm text-wb-taupe">{p.by.join(', ')}</p>}
              </li>
            ))}
          </ul>
        </div>
      )
  }
}

export function MapPart({ card, state }: { card: Pick<PlaceCard, 'position' | 'nearest'>; state: LiveState }) {
  const image = state.kind === 'ready' && state.live.state === 'live' ? state.live.mapImage : null
  return (
    <div>
      {state.kind === 'loading' && card.position ? (
        <Tile className="h-32 w-full" />
      ) : image ? (
        <img src={image} alt="Map of where it is" className="h-32 w-full rounded-2xl object-cover" />
      ) : card.position ? (
        <ExtLink href={mapsLink(card.position)}>Open in Google Maps</ExtLink>
      ) : null}
      <p className="mt-2 text-base text-wb-ink">{distanceLine(card.position ? card.nearest : null)}</p>
      {!card.position && <p className="text-sm text-wb-soft">A place needs a map position before it can be approved.</p>}
    </div>
  )
}

export function Reviews({ state, listing }: { state: LiveState; listing: string | null }) {
  if (state.kind === 'loading') return <Tile className="mt-4 h-24 w-full" />
  const live = state.live
  if (live.state !== 'live') return null
  if (live.reviews.length === 0) return <p className="mt-6 text-base text-wb-soft">{NO_REVIEWS_LINE}</p>
  return (
    <div className="mt-6">
      <p className="text-sm text-wb-taupe">Reviews from Google, newest that mention women, staff or atmosphere first</p>
      <ul className="mt-3 space-y-4">
        {live.reviews.map((r, i) => (
          <li key={i}>
            <p className="text-base text-wb-ink break-words">“{r.text}”</p>
            <p className="mt-1 text-sm text-wb-taupe">
              {[r.author, r.when, 'from Google'].filter(Boolean).join(' · ')}
            </p>
          </li>
        ))}
      </ul>
      {listing && (
        <p className="mt-4">
          <ExtLink href={listing}>See all reviews on Google</ExtLink>
        </p>
      )}
    </div>
  )
}
