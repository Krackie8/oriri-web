/** The card for a new activity at a place she has already approved: the place's photos, name and map, and that one activity. */
import React, { useState } from 'react'
import type { CardActivity, ListActivity, PlaceCard } from '../../wellness/functionClient/admin'
import { REJECT_CHIPS, approveLabel, doneMessage } from '../catalogueView'
import { activityApproveBody, rejectBody } from './edit'
import { ActivityEditForm } from './EditForms'
import { liveMode } from './intake'
import { MapPart, listingOf, useLive } from './LiveParts'
import { ActivityPrice, CardError, CardLoading, PlaceHead, usePlaceCard } from './PlaceParts'
import RejectSheet from './RejectSheet'
import { BLUSH, BottomBar, CardTop, PILL, QUIET, type CardContext } from './shared'

interface Props { ctx: CardContext; row: ListActivity; back: string; position: string | null; onBack: () => void }

export default function ActivityCardView({ ctx, row, back, position, onBack }: Props) {
  const { load, reload } = usePlaceCard(ctx, row.placeId)
  return (
    <div>
      <CardTop back={back} onBack={onBack} position={position} />
      {load.kind === 'loading' ? <CardLoading /> : load.kind === 'error' ? <CardError problem={load.problem} onRetry={reload} /> : <Ready ctx={ctx} row={row} card={load.card} />}
    </div>
  )
}

function Ready({ ctx, row, card }: { ctx: CardContext; row: ListActivity; card: PlaceCard }) {
  const live = useLive(ctx, card.id, liveMode(card))
  const listing = listingOf(card, live.state)
  const activity: CardActivity = card.activities.find((a) => a.itemId === row.itemId) ?? {
    itemId: row.itemId, title: row.title, status: 'pending', priceMinAed: row.priceMinAed, priceMaxAed: row.priceMaxAed, durationMin: row.durationMin, priceSource: null,
  }
  const [mode, setMode] = useState<'card' | 'reject' | 'edit'>('card')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const undo = { target: 'place_activity', placeId: row.placeId, itemId: row.itemId } as const
  const send = (body: Parameters<typeof ctx.client.decideActivity>[2], message: string) =>
    ctx.decide(() => ctx.client.decideActivity(row.placeId, row.itemId, body), message, undo)

  const approve = async () => {
    setBusy(true)
    setProblem(null)
    const p = await send(activityApproveBody(activity, null), doneMessage(activity.title, 'approved', 0))
    setBusy(false)
    setProblem(p)
  }

  if (mode === 'edit') {
    return (
      <div className="mt-6">
        <ActivityEditForm
          activity={activity}
          onCancel={() => setMode('card')}
          onSubmit={(draft) => {
            const body = activityApproveBody(activity, draft)
            return send(body, doneMessage(activity.title, body.decision, 0))
          }}
        />
      </div>
    )
  }

  return (
    <>
      <PlaceHead card={card} live={live.state} listing={listing} onRetry={live.retry} />
      <section className="mt-8">
        <h2 className="text-lg text-wb-ink">New activity</h2>
        <p className="mt-3 text-base text-wb-ink break-words">{activity.title}</p>
        <ActivityPrice a={activity} />
      </section>
      <section className="mt-8">
        <MapPart card={card} state={live.state} />
      </section>

      <BottomBar problem={problem}>
        <button type="button" disabled={busy} onClick={() => setMode('reject')} className={QUIET}>
          Reject
        </button>
        <button type="button" disabled={busy} onClick={() => setMode('edit')} className={QUIET}>
          Edit
        </button>
        <button type="button" disabled={busy} onClick={() => void approve()} className={PILL} style={BLUSH}>
          {approveLabel(1, false, true)}
        </button>
      </BottomBar>

      {mode === 'reject' && (
        <RejectSheet
          onCancel={() => setMode('card')}
          onReject={async (reason, note) => {
            const label = REJECT_CHIPS.find((c) => c.reason === reason)?.label
            const p = await send(rejectBody(reason, note), doneMessage(activity.title, 'rejected', 0, label))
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
