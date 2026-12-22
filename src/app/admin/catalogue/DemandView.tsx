/**
 * Place demand and prices going stale, for Ren.
 * - Demand: per week, activity and area. A cell with fewer than 5 Members has no numbers, only "fewer than 5". Never per Member.
 * - Prices going stale: approved activities whose price was last checked over 45 days ago, oldest first.
 */
import React, { useCallback, useEffect, useState } from 'react'
import type { DemandRow, StalePrice } from '../../wellness/functionClient/admin'
import { BLUSH, BackLink, PILL, type CardContext } from './shared'

interface Props { ctx: CardContext; onBack: () => void }
type Load<T> = { kind: 'loading' } | { kind: 'error' } | { kind: 'ready'; data: T }

const FEWER = 'fewer than 5'
const WEEKS = 4

function Retry({ text, onRetry }: { text: string; onRetry: () => void }) {
  return (
    <div role="alert" className="mt-3">
      <p className="text-base text-wb-ink">{text}</p>
      <button type="button" onClick={onRetry} className={`mt-3 ${PILL}`} style={BLUSH}>
        Try again
      </button>
    </div>
  )
}

export const demandCountsLine = (r: DemandRow): string =>
  r.members === null ? FEWER : `${r.shown} shown · ${r.taps} taps · ${r.went} went · ${r.members} Members`

export const staleLine = (s: StalePrice): string =>
  s.days === null ? 'Never checked' : `Checked ${s.days} days ago`

export default function DemandView({ ctx, onBack }: Props) {
  const [demand, setDemand] = useState<Load<DemandRow[]>>({ kind: 'loading' })
  const [stale, setStale] = useState<Load<StalePrice[]>>({ kind: 'loading' })

  const loadDemand = useCallback(async () => {
    const a = await ctx.guarded(() => ctx.client.placeDemand(WEEKS))
    if (!a.stale) setDemand(a.value.ok ? { kind: 'ready', data: a.value.data } : { kind: 'error' })
  }, [ctx])
  const loadStale = useCallback(async () => {
    const a = await ctx.guarded(() => ctx.client.stalePrices())
    if (!a.stale) setStale(a.value.ok ? { kind: 'ready', data: a.value.data } : { kind: 'error' })
  }, [ctx])
  useEffect(() => {
    void loadDemand()
    void loadStale()
  }, [loadDemand, loadStale])

  return (
    <div>
      <BackLink label="Catalogue" onClick={onBack} />
      <h1 className="mt-4 text-2xl sm:text-3xl text-wb-ink">Demand</h1>
      <section className="mt-6">
        <p className="text-sm text-wb-soft">The last {WEEKS} weeks, by activity and area. Weeks start on Monday.</p>
        {demand.kind === 'loading' ? (
          <p className="mt-3 text-base text-wb-soft">One moment…</p>
        ) : demand.kind === 'error' ? (
          <Retry text="Couldn't load the demand." onRetry={() => void loadDemand()} />
        ) : demand.data.length === 0 ? (
          <p className="mt-3 text-base text-wb-soft">Nothing yet.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {demand.data.map((r) => (
              <li key={`${r.weekStart}|${r.activity}|${r.area}`} className="rounded-2xl border border-wb-sand bg-wb-shell px-4 py-3">
                <span className="block text-base text-wb-ink break-words">{r.activity} · {r.area}</span>
                <span className="block text-sm text-wb-soft">Week of {r.weekStart} · {demandCountsLine(r)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-12">
        <h2 className="text-lg text-wb-ink">Prices going stale</h2>
        {stale.kind === 'loading' ? (
          <p className="mt-3 text-base text-wb-soft">One moment…</p>
        ) : stale.kind === 'error' ? (
          <Retry text="Couldn't load the prices." onRetry={() => void loadStale()} />
        ) : stale.data.length === 0 ? (
          <p className="mt-3 text-base text-wb-soft">Every price was checked in the last 45 days.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {stale.data.map((s) => (
              <li key={`${s.placeId}|${s.activity}`} className="rounded-2xl border border-wb-sand bg-wb-shell px-4 py-3">
                <span className="block text-base text-wb-ink break-words">{s.placeName}</span>
                <span className="block text-sm text-wb-soft">{s.activity} · {staleLine(s)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
