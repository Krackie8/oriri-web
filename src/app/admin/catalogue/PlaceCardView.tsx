/** The card for a new place: photos, hours, activities to tick, the map, how it feels, and the decision. */
import React, { useState } from 'react'
import type { ListPlace, PlaceCard } from '../../wellness/functionClient/admin'
import { REJECT_CHIPS, approveLabel, doneMessage } from '../catalogueView'
import { pendingOf, placeApproveBody, rejectBody } from './edit'
import { PlaceEditForm } from './EditForms'
import { liveMode } from './intake'
import { MapPart, listingOf, useLive } from './LiveParts'
import { ActivityPrice, CardError, CardLoading, HowItFeels, PlaceHead, usePlaceCard } from './PlaceParts'
import RejectSheet from './RejectSheet'
import { BLUSH, BottomBar, CardTop, PILL, QUIET, type CardContext } from './shared'

interface Props { ctx: CardContext; row: ListPlace; back: string; position: string | null; onBack: () => void }

export default function PlaceCardView({ ctx, row, back, position, onBack }: Props) {
  const { load, reload } = usePlaceCard(ctx, row.id)
  return (
    <div>
      <CardTop back={back} onBack={onBack} position={position} />
      {load.kind === 'loading' ? <CardLoading /> : load.kind === 'error' ? <CardError problem={load.problem} onRetry={reload} /> : <Ready ctx={ctx} card={load.card} row={row} />}
    </div>
  )
}

function Ready({ ctx, card, row }: { ctx: CardContext; card: PlaceCard; row: ListPlace }) {
  const live = useLive(ctx, card.id, liveMode(card))
  const listing = listingOf(card, live.state)
  const pending = pendingOf(card)
  const [ticked, setTicked] = useState<Set<string>>(() => new Set(pending.map((a) => a.itemId)))
  const [mode, setMode] = useState<'card' | 'reject' | 'edit'>('card')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const n = ticked.size
  const undo = { target: 'place', placeId: card.id } as const

  const toggle = (id: string) =>
    setTicked((t) => {
      const next = new Set(t)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const approve = async () => {
    if (n === 0) return setMode('reject')
    setBusy(true)
    setProblem(null)
    const p = await ctx.decide(() => ctx.client.decidePlace(card.id, placeApproveBody(card, ticked, null)), doneMessage(card.name, 'approved', n), undo)
    setBusy(false)
    setProblem(p)
  }

  if (mode === 'edit') {
    return (
      <div className="mt-6">
        <PlaceEditForm
          card={card}
          ticked={ticked}
          onCancel={() => setMode('card')}
          onSubmit={(draft) => {
            const body = placeApproveBody(card, ticked, draft)
            const name = body.edits?.name ?? card.name
            return ctx.decide(() => ctx.client.decidePlace(card.id, body), doneMessage(name, body.decision, n), undo)
          }}
        />
      </div>
    )
  }

  return (
    <>
      <PlaceHead card={card} live={live.state} listing={listing} onRetry={live.retry} />
      {row.suggestedByMember && (
        <p className="mt-3">
          <span className="rounded-full border border-wb-sand px-2.5 text-sm text-wb-taupe">Suggested by a Member</span>
        </p>
      )}

      {pending.length > 0 && (
        <section className="mt-8">
          <h2 className="text-lg text-wb-ink">Activities</h2>
          <p className="text-sm text-wb-soft">Untick any you don't trust.</p>
          <ul className="mt-3 space-y-3">
            {pending.map((a) => (
              <li key={a.itemId}>
                <label className="flex items-start gap-3">
                  <input type="checkbox" checked={ticked.has(a.itemId)} onChange={() => toggle(a.itemId)} className="mt-1 h-5 w-5 shrink-0 accent-[#C98A90]" />
                  <span className="min-w-0">
                    <span className="block text-base text-wb-ink break-words">{a.title}</span>
                    <ActivityPrice a={a} />
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-8">
        <MapPart card={card} state={live.state} />
      </section>

      <HowItFeels card={card} live={live.state} listing={listing} />

      <BottomBar problem={problem}>
        <button type="button" disabled={busy} onClick={() => setMode('reject')} className={QUIET}>
          Reject
        </button>
        <button type="button" disabled={busy || n === 0 || !card.position} onClick={() => setMode('edit')} className={QUIET}>
          Edit
        </button>
        <button type="button" disabled={busy || (n > 0 && !card.position)} onClick={() => void approve()} className={PILL} style={BLUSH}>
          {approveLabel(n, false)}
        </button>
      </BottomBar>

      {mode === 'reject' && (
        <RejectSheet
          onCancel={() => setMode('card')}
          onReject={async (reason, note) => {
            const label = REJECT_CHIPS.find((c) => c.reason === reason)?.label
            const p = await ctx.decide(() => ctx.client.decidePlace(card.id, { ...rejectBody(reason, note), activities: [] }), doneMessage(card.name, 'rejected', 0, label), undo)
            if (p) {
              setMode('card')
              setProblem(p)
            }
          }}
        />
      )}
    </>
  )
}
