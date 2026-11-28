/** "Why not this one?": a sheet over the card with the reason chips and an optional note. */
import React, { useEffect, useRef, useState } from 'react'
import type { RejectReason } from '../../wellness/functionClient/admin'
import { REJECT_CHIPS } from '../catalogueView'
import { LIMITS } from './edit'
import { BLUSH, FIELD, FOCUS, PILL, QUIET } from './shared'

export default function RejectSheet({ onCancel, onReject }: { onCancel: () => void; onReject: (reason: RejectReason, note: string) => Promise<void> }) {
  const [reason, setReason] = useState<RejectReason | null>(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const first = useRef<HTMLButtonElement>(null)
  const cancel = useRef(onCancel)
  cancel.current = onCancel

  useEffect(() => {
    first.current?.focus()
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && cancel.current()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [])

  const send = async () => {
    if (!reason || busy) return
    setBusy(true)
    await onReject(reason, note)
    setBusy(false)
  }

  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-black/30" onClick={onCancel}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="reject-q"
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-t-3xl bg-wb-paper px-6 pb-[max(env(safe-area-inset-bottom),24px)] pt-5"
      >
        <h2 id="reject-q" className="text-xl text-wb-ink">
          Why not this one?
        </h2>
        <div className="mt-4 flex flex-wrap gap-2" role="radiogroup" aria-label="Reason">
          {REJECT_CHIPS.map((c, i) => (
            <button
              key={c.reason}
              ref={i === 0 ? first : undefined}
              type="button"
              role="radio"
              aria-checked={reason === c.reason}
              onClick={() => setReason(c.reason)}
              className={`rounded-full border px-4 py-2 text-base ${FOCUS} ${reason === c.reason ? 'border-transparent text-white' : 'border-wb-sand text-wb-ink'}`}
              style={reason === c.reason ? BLUSH : undefined}
            >
              {c.label}
            </button>
          ))}
        </div>
        <label className="mt-5 block">
          <span className="text-sm text-wb-taupe">Add a note (optional)</span>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={LIMITS.note} rows={3} className={`mt-1 ${FIELD}`} />
        </label>
        <div className="mt-5 flex flex-wrap justify-end gap-3">
          <button type="button" onClick={onCancel} className={QUIET}>
            Cancel
          </button>
          <button type="button" disabled={!reason || busy} onClick={() => void send()} className={PILL} style={BLUSH}>
            Reject
          </button>
        </div>
      </div>
    </div>
  )
}
