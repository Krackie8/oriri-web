/** "This week's run": the latest sweep's numbers, and undoing the whole run. */
import React, { useState } from 'react'
import type { LatestRun } from '../../wellness/functionClient/admin'
import { catalogueProblem } from '../../wellness/functionClient/admin'
import { canUndoRun, failedSourcesLine, runDay, runHeading, runLines, trustedLine, undoRunConfirm, undoRunResult } from '../catalogueView'
import { BLUSH, BackLink, PILL, QUIET, TRY_AGAIN, type CardContext } from './shared'

interface Props {
  ctx: CardContext
  run: LatestRun
  onBack: () => void
  /** Asks the server again for the run and the list; resolves with the fresh run. */
  onChanged: () => Promise<LatestRun | null>
}

export default function RunView({ ctx, run: first, onBack, onChanged }: Props) {
  const [run, setRun] = useState(first)
  const [confirm, setConfirm] = useState<LatestRun | null>(null)
  const [busy, setBusy] = useState(false)
  const [said, setSaid] = useState<string | null>(null)
  const showNumbers = run.status === 'done' || run.status === 'undone'
  // Shown whatever the status: on a failed run it is often the reason.
  const failedLine = failedSourcesLine(run.sources)
  const trusted = showNumbers ? trustedLine(run.counts) : null
  const canUndo = canUndoRun(run)

  // The confirm line's figures are asked for live at the moment she taps.
  const ask = async () => {
    setBusy(true)
    setSaid(null)
    const a = await ctx.guarded(() => ctx.client.latestRun())
    if (a.stale) return
    setBusy(false)
    if (!a.value.ok || !a.value.data) return setSaid(TRY_AGAIN)
    setRun(a.value.data)
    if (canUndoRun(a.value.data)) setConfirm(a.value.data)
  }

  const undo = async (r: LatestRun) => {
    setBusy(true)
    const a = await ctx.guarded(() => ctx.client.undoRun(r.id))
    if (a.stale) return
    setConfirm(null)
    setSaid(a.value.ok ? undoRunResult(a.value.data) : (catalogueProblem(a.value.error) ?? TRY_AGAIN))
    const fresh = await onChanged()
    if (fresh) setRun(fresh)
    setBusy(false)
  }

  return (
    <div>
      <BackLink label="Catalogue" onClick={onBack} />
      <h1 className="mt-6 text-2xl sm:text-3xl text-wb-ink">{runDay(run.startedAt)}</h1>
      <p className="mt-2 text-base text-wb-soft">{runHeading(run)}</p>

      {showNumbers && (
        <dl className="mt-6 divide-y divide-wb-sand rounded-2xl border border-wb-sand bg-wb-shell">
          {runLines(run.counts).map((l) => (
            <div key={l.label} className="flex items-baseline justify-between gap-4 px-5 py-3">
              <dt className="text-base text-wb-ink">{l.label}</dt>
              <dd className="text-base text-wb-ink">{l.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {trusted && <p className="mt-3 text-base text-wb-ink">{trusted}</p>}
      {failedLine && <p className="mt-3 text-base text-wb-ink">{failedLine}</p>}

      <p aria-live="polite" className="mt-6 text-base text-wb-ink">
        {said}
      </p>

      {canUndo && (
        <section className="mt-6 border-t border-wb-sand pt-6">
          <h2 className="text-lg text-wb-ink">Something look wrong with this run?</h2>
          <p className="mt-2 text-base text-wb-soft">
            Undoing it rejects the finds still waiting and puts back the updates it made. What you've already approved stays.
          </p>
          {confirm ? (
            <div className="mt-4">
              <p className="text-base text-wb-ink">{undoRunConfirm(confirm)}</p>
              <div className="mt-3 flex flex-wrap gap-3">
                <button type="button" disabled={busy} onClick={() => void undo(confirm)} className={PILL} style={BLUSH}>
                  Yes, undo it
                </button>
                <button type="button" disabled={busy} onClick={() => setConfirm(null)} className={QUIET}>
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <button type="button" disabled={busy} onClick={() => void ask()} className={`mt-4 ${QUIET}`}>
              Undo this run
            </button>
          )}
        </section>
      )}
    </div>
  )
}
