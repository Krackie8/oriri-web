/** The card for a new event: its title, when, until, its place (with live photos and map) and where we found it. */
import React, { useState } from 'react'
import type { EventDecisionBody, ListEvent } from '../../wellness/functionClient/admin'
import { REJECT_CHIPS, approveLabel, doneMessage, untilLine } from '../catalogueView'
import { eventApproveBody, rejectBody } from './edit'
import { EventEditForm } from './EditForms'
import { MapPart, PhotoStrip, listingOf, useLive } from './LiveParts'
import { usePlaceCard } from './PlaceParts'
import RejectSheet from './RejectSheet'
import { BLUSH, BottomBar, CardTop, ExtLink, PILL, QUIET, type CardContext } from './shared'

interface Props { ctx: CardContext; row: ListEvent; back: string; position: string | null; onBack: () => void }

export default function EventCardView({ ctx, row, back, position, onBack }: Props) {
  const [mode, setMode] = useState<'card' | 'reject' | 'edit'>('card')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const undo = { target: 'event', itemId: row.id } as const
  const send = (body: EventDecisionBody, message: string) => ctx.decide(() => ctx.client.decideEvent(row.id, body), message, undo)

  const approve = async () => {
    setBusy(true)
    setProblem(null)
    const p = await send(eventApproveBody(row, null), doneMessage(row.title, 'approved', 0))
    setBusy(false)
    setProblem(p)
  }

  if (mode === 'edit') {
    return (
      <div>
        <CardTop back={back} onBack={onBack} position={position} />
        <div className="mt-6">
          <EventEditForm
            event={row}
            onCancel={() => setMode('card')}
            onSubmit={(draft) => {
              const body = eventApproveBody(row, draft)
              return send(body, doneMessage(body.edits?.title ?? row.title, body.decision, 0))
            }}
          />
        </div>
      </div>
    )
  }

  return (
    <div>
      <CardTop back={back} onBack={onBack} position={position} />
      <h1 className="mt-5 text-2xl sm:text-3xl text-wb-ink break-words">{row.title}</h1>
      <div className="mt-2 space-y-1 text-base text-wb-soft">
        {row.timeNote && <p>{row.timeNote}</p>}
        {row.endsOn && <p>{untilLine(row.endsOn)}</p>}
        {row.sourceUrl && (
          <p>
            <ExtLink href={row.sourceUrl}>where we found it</ExtLink>
          </p>
        )}
      </div>

      {row.placeId && <EventPlace ctx={ctx} placeId={row.placeId} placeName={row.placeName} />}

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
            const p = await send(rejectBody(reason, note), doneMessage(row.title, 'rejected', 0, label))
            if (p) {
              setMode('card')
              setProblem(p)
            }
          }}
        />
      )}
    </div>
  )
}

function EventPlace({ ctx, placeId, placeName }: { ctx: CardContext; placeId: string; placeName: string | null }) {
  const { load } = usePlaceCard(ctx, placeId)
  const live = useLive(ctx, placeId)
  const card = load.kind === 'ready' ? load.card : null
  const listing = listingOf(card, live.state)
  return (
    <section className="mt-8">
      <h2 className="text-lg text-wb-ink">Where</h2>
      <p className="mt-2 text-base text-wb-ink break-words">{card?.name ?? placeName}</p>
      <div className="mt-3">
        <PhotoStrip state={live.state} listing={listing} onRetry={live.retry} />
      </div>
      {card && (
        <div className="mt-4">
          <MapPart card={card} state={live.state} />
        </div>
      )}
    </section>
  )
}
