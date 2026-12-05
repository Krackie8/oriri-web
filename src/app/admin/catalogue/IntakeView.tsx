/** "Add a place" (Ren pastes a venue's website) and the Queue below it: what's waiting, and what came in lately. */
import React, { useCallback, useEffect, useState } from 'react'
import { catalogueProblem, type IntakeQueue } from '../../wellness/functionClient/admin'
import { normaliseWebsite, usableWebsite, WEBSITE_PROBLEM } from '../../wellness/bestie/siteLink'
import { ADD_COPY, areaOptions, intakeAnswer, queueLines, routeWord, stateWord } from './intake'
import { BLUSH, BackLink, ExtLink, FIELD, Field, PILL, TRY_AGAIN, type CardContext } from './shared'

interface Props { ctx: CardContext; onBack: () => void }

type Load = { kind: 'loading' } | { kind: 'error' } | { kind: 'ready'; queue: IntakeQueue }

export default function IntakeView({ ctx, onBack }: Props) {
  const [website, setWebsite] = useState('')
  const [siteTouched, setSiteTouched] = useState(false)
  const [area, setArea] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [answer, setAnswer] = useState<{ ok: boolean; text: string } | null>(null)
  const [load, setLoad] = useState<Load>({ kind: 'loading' })

  const reload = useCallback(async () => {
    const a = await ctx.guarded(() => ctx.client.intakeQueue())
    if (a.stale) return
    setLoad(a.value.ok ? { kind: 'ready', queue: a.value.data } : { kind: 'error' })
  }, [ctx])
  useEffect(() => {
    void reload()
  }, [reload])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (!usableWebsite(website)) return setSiteTouched(true)
    setBusy(true)
    setAnswer(null)
    const a = await ctx.guarded(() => ctx.client.addIntake({ website: normaliseWebsite(website), area, note: note.trim() }))
    if (a.stale) return
    setBusy(false)
    if (a.value.ok) {
      setAnswer({ ok: true, text: intakeAnswer(a.value.data) })
      if (a.value.data === 'queued') {
        setWebsite('')
        setSiteTouched(false)
        setNote('')
        void reload()
      }
    } else {
      setAnswer({ ok: false, text: catalogueProblem(a.value.error) ?? TRY_AGAIN })
    }
  }

  return (
    <div>
      <BackLink label="Catalogue" onClick={onBack} />
      <h1 className="mt-4 text-2xl sm:text-3xl text-wb-ink">{ADD_COPY.title}</h1>
      <p className="mt-2 text-base text-wb-soft">{ADD_COPY.hint}</p>

      <form onSubmit={(e) => void submit(e)} className="mt-6 space-y-5" noValidate>
        <Field label="Their website">
          <input type="text" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={website} onChange={(e) => setWebsite(e.target.value)} onBlur={() => website.trim() !== '' && setSiteTouched(true)} aria-invalid={siteTouched && !usableWebsite(website)} placeholder="https://" className={FIELD} />
          {siteTouched && !usableWebsite(website) && <p className="mt-1 text-sm text-wb-plum" role="alert">{WEBSITE_PROBLEM}</p>}
        </Field>
        <Field label="Area">
          <select required value={area} onChange={(e) => setArea(e.target.value)} className={FIELD}>
            <option value="" disabled>
              Pick an area
            </option>
            {areaOptions().map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </Field>
        <Field label="A note (optional)">
          <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={280} rows={2} className={FIELD} />
        </Field>
        <div className="flex flex-wrap items-center gap-4">
          <button type="submit" disabled={busy || !website.trim() || !area} className={PILL} style={BLUSH}>
            {ADD_COPY.button}
          </button>
          {answer && (
            <p role={answer.ok ? 'status' : 'alert'} className="text-base text-wb-ink">
              {answer.text}
            </p>
          )}
        </div>
      </form>

      <section className="mt-12">
        <h2 className="text-lg text-wb-ink">Queue</h2>
        {load.kind === 'loading' ? (
          <p className="mt-3 text-base text-wb-soft">One moment…</p>
        ) : load.kind === 'error' ? (
          <div role="alert" className="mt-3">
            <p className="text-base text-wb-ink">Couldn't load the queue.</p>
            <button type="button" onClick={() => void reload()} className={`mt-3 ${PILL}`} style={BLUSH}>
              Try again
            </button>
          </div>
        ) : (
          <QueueBody queue={load.queue} />
        )}
      </section>
    </div>
  )
}

function QueueBody({ queue }: { queue: IntakeQueue }) {
  const lines = queueLines(queue.counts)
  if (lines.length === 0 && queue.recent.length === 0) return <p className="mt-3 text-base text-wb-soft">Nothing in the queue yet.</p>
  return (
    <>
      {lines.length > 0 && (
        <ul className="mt-3 space-y-1">
          {lines.map((l) => (
            <li key={l} className="text-base text-wb-ink">
              {l}
            </li>
          ))}
        </ul>
      )}
      {queue.recent.length > 0 && (
        <ul className="mt-5 space-y-3">
          {queue.recent.map((r) => (
            <li key={r.intakeId} className="rounded-2xl border border-wb-sand bg-wb-shell px-4 py-3">
              <p className="text-base text-wb-ink break-words">{r.name ?? hostText(r.website) ?? 'A place'}</p>
              <p className="text-sm text-wb-soft break-words">
                {[routeWord(r.route), stateWord(r.state), r.outcome].filter(Boolean).join(' · ')}
              </p>
              {r.website && (
                <p className="mt-1">
                  <ExtLink href={r.website}>Their website</ExtLink>
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

function hostText(url: string | null): string | null {
  if (!url) return null
  try {
    return new URL(url).host
  } catch {
    return null
  }
}
