/**
 * "Edit, then approve": full-screen forms with only what the live route accepts.
 * A problem comes back in the route's words and shows under the field it belongs to.
 */
import React, { useState } from 'react'
import type { CardActivity, ListEvent, PlaceCard } from '../../wellness/functionClient/admin'
import { DUBAI_AREAS } from '../../wellness/content'
import { approveLabel } from '../catalogueView'
import {
  LIMITS, activityProblemField, eventDraftOf, eventProblemField, pendingOf, placeDraftOf, placeProblemField, priceDraftOf,
  type EventDraft, type PlaceDraft, type PriceDraft,
} from './edit'
import { BLUSH, FIELD, Field, PILL, QUIET } from './shared'

type Problem = { field: string; text: string } | null
const AREA_LIST_ID = 'catalogue-home-areas'

function FormShell({ heading, label, busy, problem, onCancel, onSubmit, children }: {
  heading: string; label: string; busy: boolean; problem: Problem; onCancel: () => void; onSubmit: () => void; children: React.ReactNode
}) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit()
      }}
    >
      <h1 className="text-2xl sm:text-3xl text-wb-ink">{heading}</h1>
      <div className="mt-8 space-y-5">{children}</div>
      {problem?.field === 'form' && (
        <p role="alert" className="mt-6 text-base text-wb-ink">
          {problem.text}
        </p>
      )}
      <div className="mt-8 flex flex-wrap gap-3">
        <button type="submit" disabled={busy} className={PILL} style={BLUSH}>
          {label}
        </button>
        <button type="button" onClick={onCancel} className={QUIET}>
          Cancel
        </button>
      </div>
    </form>
  )
}

function PriceFields({ title, draft, error, onChange }: { title: string; draft: PriceDraft; error: string | null; onChange: (d: PriceDraft) => void }) {
  const set = (k: keyof PriceDraft) => (e: React.ChangeEvent<HTMLInputElement>) => onChange({ ...draft, [k]: e.target.value })
  return (
    <fieldset className="rounded-2xl border border-wb-sand px-4 pb-4 pt-2">
      <legend className="px-1 text-base text-wb-ink">{title}</legend>
      <div className="grid grid-cols-3 gap-3">
        <Field label="AED from">
          <input type="number" inputMode="decimal" min={0} max={5000} step="any" value={draft.min} onChange={set('min')} className={FIELD} />
        </Field>
        <Field label="AED to">
          <input type="number" inputMode="decimal" min={0} max={5000} step="any" value={draft.max} onChange={set('max')} className={FIELD} />
        </Field>
        <Field label="Minutes">
          <input type="number" inputMode="numeric" min={1} max={1440} step={1} value={draft.mins} onChange={set('mins')} className={FIELD} />
        </Field>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-wb-ink">
          {error}
        </p>
      )}
    </fieldset>
  )
}

export function PlaceEditForm({ card, ticked, onCancel, onSubmit }: {
  card: PlaceCard; ticked: ReadonlySet<string>; onCancel: () => void; onSubmit: (d: PlaceDraft) => Promise<string | null>
}) {
  const [d, setD] = useState<PlaceDraft>(() => placeDraftOf(card))
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<Problem>(null)
  const err = (field: string) => (problem?.field === field ? problem.text : null)
  const acts = pendingOf(card).filter((a) => ticked.has(a.itemId))

  const submit = async () => {
    if (busy) return
    setBusy(true)
    setProblem(null)
    const text = await onSubmit(d)
    setBusy(false)
    if (text) setProblem({ field: placeProblemField(text, card, ticked, d), text })
  }

  return (
    <FormShell heading="Edit, then approve" label={approveLabel(acts.length, true)} busy={busy} problem={problem} onCancel={onCancel} onSubmit={() => void submit()}>
      <Field label="Name" error={err('name')}>
        <input value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} maxLength={LIMITS.name} required className={FIELD} />
      </Field>
      <Field label="Area" error={err('area')}>
        <input value={d.area} onChange={(e) => setD({ ...d, area: e.target.value })} maxLength={LIMITS.area} list={AREA_LIST_ID} className={FIELD} />
        <datalist id={AREA_LIST_ID}>
          {DUBAI_AREAS.filter((a) => a !== 'Somewhere else').map((a) => (
            <option key={a} value={a} />
          ))}
        </datalist>
      </Field>
      {acts.map((a) => (
        <PriceFields
          key={a.itemId}
          title={a.title}
          draft={d.acts[a.itemId] ?? priceDraftOf(a)}
          error={err(`act:${a.itemId}`)}
          onChange={(p) => setD({ ...d, acts: { ...d.acts, [a.itemId]: p } })}
        />
      ))}
      {card.signals.map((s) => (
        <Field key={s.id} label="What their site says" error={err(`signal:${s.id}`)}>
          <input
            value={d.signals[s.id] ?? ''}
            onChange={(e) => setD({ ...d, signals: { ...d.signals, [s.id]: e.target.value } })}
            maxLength={LIMITS.signal}
            required
            className={FIELD}
          />
        </Field>
      ))}
    </FormShell>
  )
}

export function ActivityEditForm({ activity, onCancel, onSubmit }: {
  activity: CardActivity; onCancel: () => void; onSubmit: (d: PriceDraft) => Promise<string | null>
}) {
  const [d, setD] = useState<PriceDraft>(() => priceDraftOf(activity))
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<Problem>(null)

  const submit = async () => {
    if (busy) return
    setBusy(true)
    setProblem(null)
    const text = await onSubmit(d)
    setBusy(false)
    if (text) setProblem({ field: activityProblemField(text), text })
  }

  return (
    <FormShell heading="Edit, then approve" label={approveLabel(1, true, true)} busy={busy} problem={problem} onCancel={onCancel} onSubmit={() => void submit()}>
      <PriceFields title={activity.title} draft={d} error={problem?.field === 'price' ? problem.text : null} onChange={setD} />
    </FormShell>
  )
}

export function EventEditForm({ event, onCancel, onSubmit }: {
  event: ListEvent; onCancel: () => void; onSubmit: (d: EventDraft) => Promise<string | null>
}) {
  const [d, setD] = useState<EventDraft>(() => eventDraftOf(event))
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<Problem>(null)
  const err = (field: string) => (problem?.field === field ? problem.text : null)

  const submit = async () => {
    if (busy) return
    setBusy(true)
    setProblem(null)
    const text = await onSubmit(d)
    setBusy(false)
    if (text) setProblem({ field: eventProblemField(text, d), text })
  }

  return (
    <FormShell heading="Edit, then approve" label={approveLabel(1, true, true)} busy={busy} problem={problem} onCancel={onCancel} onSubmit={() => void submit()}>
      <Field label="Title" error={err('title')}>
        <input value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} maxLength={LIMITS.name} required className={FIELD} />
      </Field>
      <Field label="When" error={err('timeNote')}>
        <input value={d.timeNote} onChange={(e) => setD({ ...d, timeNote: e.target.value })} maxLength={LIMITS.timeNote} className={FIELD} />
      </Field>
      <Field label="Until" error={err('endsOn')}>
        <input type="date" value={d.endsOn} onChange={(e) => setD({ ...d, endsOn: e.target.value })} className={FIELD} />
      </Field>
    </FormShell>
  )
}
