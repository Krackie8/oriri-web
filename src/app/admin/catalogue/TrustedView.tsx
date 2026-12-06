/** "Went in without you": the places the trusted lane approved lately (with Remove), and a switch per kind of place. */
import React, { useCallback, useEffect, useState } from 'react'
import { catalogueProblem, type RejectReason, type SlugSwitch, type TrustedPlace } from '../../wellness/functionClient/admin'
import { priceLine } from '../catalogueView'
import { WENT_IN, placeSlugName, removedLine, slugName } from './intake'
import RejectSheet from './RejectSheet'
import { BLUSH, BackLink, FOCUS, PILL, QUIET, TRY_AGAIN, type CardContext } from './shared'

const DAYS = 7
interface Props { ctx: CardContext; onBack: () => void }

type Load<T> = { kind: 'loading' } | { kind: 'error' } | { kind: 'ready'; data: T }

export default function TrustedView({ ctx, onBack }: Props) {
  const [places, setPlaces] = useState<Load<TrustedPlace[]>>({ kind: 'loading' })
  const [slugs, setSlugs] = useState<Load<SlugSwitch[]>>({ kind: 'loading' })
  const [removing, setRemoving] = useState<TrustedPlace | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const loadPlaces = useCallback(async () => {
    const a = await ctx.guarded(() => ctx.client.trustedPlaces(DAYS))
    if (!a.stale) setPlaces(a.value.ok ? { kind: 'ready', data: a.value.data } : { kind: 'error' })
  }, [ctx])
  const loadSlugs = useCallback(async () => {
    const a = await ctx.guarded(() => ctx.client.trustedSlugs())
    if (!a.stale) setSlugs(a.value.ok ? { kind: 'ready', data: a.value.data } : { kind: 'error' })
  }, [ctx])
  useEffect(() => {
    void loadPlaces()
    void loadSlugs()
  }, [loadPlaces, loadSlugs])

  const remove = async (reason: RejectReason, note: string) => {
    const p = removing
    if (!p) return
    const a = await ctx.guarded(() => ctx.client.removeTrusted(p.placeId, reason, note.trim()))
    if (a.stale) return
    if (!a.value.ok) {
      setRemoving(null)
      setMessage(catalogueProblem(a.value.error) ?? TRY_AGAIN)
      return
    }
    setRemoving(null)
    setMessage(a.value.data === 'removed' ? `${p.name} is out.` : "That one isn't on the list any more.")
    void loadPlaces()
    void loadSlugs()
  }

  const toggle = async (s: SlugSwitch) => {
    if (slugs.kind !== 'ready') return
    const next = !s.on
    setSlugs({ kind: 'ready', data: slugs.data.map((x) => (x.slug === s.slug ? { ...x, on: next } : x)) })
    const a = await ctx.guarded(() => ctx.client.setTrustedSlug(s.slug, next))
    if (a.stale) return
    if (!a.value.ok) {
      setMessage(catalogueProblem(a.value.error) ?? TRY_AGAIN)
      void loadSlugs()
    }
  }

  return (
    <div>
      <BackLink label="Catalogue" onClick={onBack} />
      <h1 className="mt-4 text-2xl sm:text-3xl text-wb-ink">{WENT_IN.title}</h1>
      {message && (
        <p role="status" className="mt-3 text-base text-wb-ink">
          {message}
        </p>
      )}

      {places.kind === 'loading' ? (
        <p className="mt-6 text-base text-wb-soft">One moment…</p>
      ) : places.kind === 'error' ? (
        <div role="alert" className="mt-6">
          <p className="text-base text-wb-ink">Couldn't load this list.</p>
          <button type="button" onClick={() => void loadPlaces()} className={`mt-3 ${PILL}`} style={BLUSH}>
            Try again
          </button>
        </div>
      ) : places.data.length === 0 ? (
        <p className="mt-6 text-base text-wb-soft">{WENT_IN.empty}</p>
      ) : (
        <ul className="mt-6 space-y-3">
          {places.data.map((p) => (
            <li key={p.placeId} className="flex items-center gap-4 rounded-2xl border border-wb-sand bg-wb-shell px-4 py-3">
              <span className="min-w-0 flex-1">
                <span className="block text-base text-wb-ink break-words">{p.name}</span>
                <span className="block text-sm text-wb-soft break-words">
                  {[p.area, placeSlugName(p.slug, slugs.kind === 'ready' ? slugs.data : null), priceLine({ priceMinAed: p.priceMinAed, priceMaxAed: p.priceMaxAed, durationMin: null })].filter(Boolean).join(' · ')}
                </span>
              </span>
              <button type="button" onClick={() => setRemoving(p)} className={QUIET}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}

      <section className="mt-12">
        <h2 className="text-lg text-wb-ink">What goes in</h2>
        {slugs.kind === 'loading' ? (
          <p className="mt-3 text-base text-wb-soft">One moment…</p>
        ) : slugs.kind === 'error' ? (
          <div role="alert" className="mt-3">
            <p className="text-base text-wb-ink">Couldn't load the switches.</p>
            <button type="button" onClick={() => void loadSlugs()} className={`mt-3 ${PILL}`} style={BLUSH}>
              Try again
            </button>
          </div>
        ) : (
          <ul className="mt-3 space-y-3">
            {slugs.data.map((s) => (
              <li key={s.slug} className="flex items-center justify-between gap-4">
                <span className="min-w-0">
                  <span className="block text-base text-wb-ink break-words">{slugName(s)}</span>
                  <span className="block text-sm text-wb-soft">
                    {WENT_IN.switchLabel} · {removedLine(s.removed30d, s.trusted30d)}
                  </span>
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={s.on}
                  aria-label={`${WENT_IN.switchLabel}: ${slugName(s)}`}
                  onClick={() => void toggle(s)}
                  className={`relative h-7 w-12 shrink-0 rounded-full ${FOCUS} ${s.on ? 'bg-[#8B9C7A]' : 'bg-wb-sand'}`}
                >
                  <span aria-hidden className={`absolute top-0.5 h-6 w-6 rounded-full bg-white transition-all ${s.on ? 'left-[22px]' : 'left-0.5'}`} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {removing && <RejectSheet onCancel={() => setRemoving(null)} onReject={remove} />}
    </div>
  )
}
