/** Loading a place's stored card, and the parts every place-shaped card shows: the head and "How it feels". */
import React, { useCallback, useEffect, useState } from 'react'
import type { CardActivity, PlaceCard } from '../../wellness/functionClient/admin'
import { catalogueProblem } from '../../wellness/functionClient/admin'
import { priceLine, todayHours, weekHours } from '../catalogueView'
import { PhotoStrip, Reviews, type LiveState } from './LiveParts'
import { BLUSH, ExtLink, FOCUS, PILL, type CardContext } from './shared'

export type CardLoad = { kind: 'loading' } | { kind: 'error'; problem: string } | { kind: 'ready'; card: PlaceCard }

export function usePlaceCard(ctx: CardContext, placeId: string | null): { load: CardLoad; reload: () => void } {
  const [load, setLoad] = useState<CardLoad>({ kind: 'loading' })
  const ask = useCallback(async () => {
    if (!placeId) return
    setLoad({ kind: 'loading' })
    const a = await ctx.guarded(() => ctx.client.placeCard(placeId))
    if (a.stale) return
    setLoad(a.value.ok ? { kind: 'ready', card: a.value.data } : { kind: 'error', problem: catalogueProblem(a.value.error) ?? "Couldn't load this one. Try again." })
  }, [ctx, placeId])
  useEffect(() => {
    void ask()
  }, [ask])
  return { load, reload: () => void ask() }
}

export function CardLoading() {
  return <p className="mt-6 text-base text-wb-soft">One moment…</p>
}

export function CardError({ problem, onRetry }: { problem: string; onRetry: () => void }) {
  return (
    <div role="alert" className="mt-6">
      <p className="text-base text-wb-ink">{problem}</p>
      <button type="button" onClick={onRetry} className={`mt-4 ${PILL}`} style={BLUSH}>
        Try again
      </button>
    </div>
  )
}

function Hours({ openingHours }: { openingHours: unknown }) {
  const [open, setOpen] = useState(false)
  const today = todayHours(openingHours, new Date())
  const week = weekHours(openingHours)
  if (!week) return <span>{today}</span>
  return (
    <>
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className={`rounded text-left underline decoration-wb-sand underline-offset-4 ${FOCUS}`}>
        {today}
      </button>
      {open && (
        <ul className="mt-2 basis-full space-y-0.5 text-sm text-wb-soft">
          {week.map((d) => (
            <li key={d}>{d}</li>
          ))}
        </ul>
      )}
    </>
  )
}

/** Photos, the name, and "area · hours · Google listing". */
export function PlaceHead({ card, live, listing, onRetry }: { card: PlaceCard; live: LiveState; listing: string | null; onRetry: () => void }) {
  const area = card.nearest?.short ?? card.areaText
  return (
    <>
      <div className="mt-4">
        <PhotoStrip state={live} listing={listing} onRetry={onRetry} website={card.website} />
      </div>
      <h1 className="mt-5 text-2xl sm:text-3xl text-wb-ink break-words">{card.name}</h1>
      <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-base text-wb-soft">
        {area && (
          <>
            <span>{area}</span>
            <span aria-hidden>·</span>
          </>
        )}
        <Hours openingHours={card.openingHours} />
        {listing && (
          <>
            <span aria-hidden>·</span>
            <ExtLink href={listing}>Google listing</ExtLink>
          </>
        )}
      </div>
    </>
  )
}

/** "AED 150–180 per person · 50 min · price from their site". */
export function ActivityPrice({ a }: { a: Pick<CardActivity, 'priceMinAed' | 'priceMaxAed' | 'durationMin' | 'priceSource'> }) {
  return (
    <p className="text-sm text-wb-soft">
      {priceLine(a)} ·{' '}
      {a.priceSource ? <ExtLink href={a.priceSource}>price from their site</ExtLink> : <span>price source not recorded</span>}
    </p>
  )
}

/** The venue's own signals, then Google's reviews. */
export function HowItFeels({ card, live, listing }: { card: PlaceCard; live: LiveState; listing: string | null }) {
  // Once Google has answered, "How it feels" stays for as long as the answer is live: even with no reviews it says so.
  const hasReviews = live.kind === 'loading' || live.live.state === 'live'
  if (card.signals.length === 0 && !hasReviews) return null
  return (
    <section className="mt-8">
      <h2 className="text-lg text-wb-ink">How it feels</h2>
      {card.signals.length > 0 && (
        <ul className="mt-3 space-y-2">
          {card.signals.map((s) => (
            <li key={s.id} className="text-base text-wb-ink break-words">
              {s.text} <ExtLink href={s.evidenceUrl}>their site</ExtLink>
            </li>
          ))}
        </ul>
      )}
      <Reviews state={live} listing={listing} />
    </section>
  )
}

