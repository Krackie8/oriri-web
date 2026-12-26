/** "Ideas from Members": Khairul or Ren says "Use it" or "Not for Bestie". A decision can always be taken back. */
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { catalogueProblem, type Idea, type IdeaDecision, type Ideas } from '../../wellness/functionClient/admin'
import { IDEAS_COPY, ideaLine, ideaName, missedLine } from './ideas'
import { BLUSH, BackLink, LINK, PILL, QUIET, TRY_AGAIN, type CardContext } from './shared'

interface Props { ctx: CardContext; onBack: () => void }
type Load = { kind: 'loading' } | { kind: 'error' } | { kind: 'ready'; data: Ideas }
const keyOf = (i: Idea) => `${i.activity}|${i.pillar}`

export default function IdeasView({ ctx, onBack }: Props) {
  const [load, setLoad] = useState<Load>({ kind: 'loading' })
  const [busy, setBusy] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [said, setSaid] = useState('')
  // The button she pressed leaves with its row, so the focus goes to the heading.
  const top = useRef<HTMLHeadingElement>(null)

  const reload = useCallback(async () => {
    const a = await ctx.guarded(() => ctx.client.activityIdeas())
    if (!a.stale) setLoad(a.value.ok ? { kind: 'ready', data: a.value.data } : { kind: 'error' })
  }, [ctx])
  useEffect(() => {
    void reload()
  }, [reload])

  const decide = async (i: Idea, decision: IdeaDecision | null) => {
    if (busy) return
    setBusy(keyOf(i))
    setProblem(null)
    const a = await ctx.guarded(() => ctx.client.decideIdea(i.activity, i.pillar, decision))
    if (a.stale) return
    setBusy(null)
    if (!a.value.ok) return setProblem(catalogueProblem(a.value.error) ?? TRY_AGAIN)
    setLoad((l) => (l.kind === 'ready' ? { kind: 'ready', data: { ...l.data, ideas: l.data.ideas.map((x) => (keyOf(x) === keyOf(i) ? { ...x, decision } : x)) } } : l))
    setSaid(`${ideaName(i)}: ${decision === 'use' ? 'chosen' : decision === 'no' ? 'not for Bestie' : 'back on the list'}.`)
    top.current?.focus()
  }

  return (
    <div>
      {/* Not while a decision is on its way: if it failed, nobody would see. */}
      <BackLink label="Catalogue" onClick={() => !busy && onBack()} />
      <h1 ref={top} tabIndex={-1} className="mt-4 text-2xl sm:text-3xl text-wb-ink focus:outline-none">
        {IDEAS_COPY.title}
      </h1>
      <p className="mt-2 text-base text-wb-soft">{IDEAS_COPY.hint}</p>
      <p role="status" className="sr-only">
        {said}
      </p>
      {problem && (
        <p role="alert" className="mt-4 text-base text-wb-plum">
          {problem}
        </p>
      )}
      {load.kind === 'loading' ? (
        <p className="mt-6 text-base text-wb-soft">One moment…</p>
      ) : load.kind === 'error' ? (
        <div role="alert" className="mt-6">
          <p className="text-base text-wb-ink">Couldn't load the ideas.</p>
          <button type="button" onClick={() => void reload()} className={`mt-3 ${PILL}`} style={BLUSH}>
            Try again
          </button>
        </div>
      ) : (
        <IdeasBody data={load.data} busy={busy} onDecide={(i, d) => void decide(i, d)} />
      )}
    </div>
  )
}

export function IdeasBody({ data, busy, onDecide }: { data: Ideas; busy: string | null; onDecide: (i: Idea, d: IdeaDecision | null) => void }) {
  const waiting = data.ideas.filter((i) => !i.decision)
  const missed = missedLine(data)
  return (
    <>
      {waiting.length === 0 ? (
        <p className="mt-6 text-base text-wb-ink">{IDEAS_COPY.empty}</p>
      ) : (
        <ul className="mt-6 space-y-3">
          {waiting.map((i) => (
            <li key={keyOf(i)} className="rounded-2xl border border-wb-sand bg-wb-shell px-4 py-4">
              <p className="text-lg text-wb-ink break-words">{i.phrase}</p>
              <p className="text-sm text-wb-soft break-words">{ideaLine(i)}</p>
              <div className="mt-3 flex flex-wrap gap-3">
                <button type="button" disabled={busy !== null} aria-label={`${IDEAS_COPY.use}: ${ideaName(i)}`} onClick={() => onDecide(i, 'use')} className={PILL} style={BLUSH}>
                  {IDEAS_COPY.use}
                </button>
                <button type="button" disabled={busy !== null} aria-label={`${IDEAS_COPY.no}: ${ideaName(i)}`} onClick={() => onDecide(i, 'no')} className={QUIET}>
                  {IDEAS_COPY.no}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {(['use', 'no'] as const).map((d) => {
        const rows = data.ideas.filter((i) => i.decision === d)
        if (rows.length === 0) return null
        return (
          <section key={d} className="mt-10">
            <h2 className="text-lg text-wb-ink">{d === 'use' ? 'Chosen' : IDEAS_COPY.no}</h2>
            {d === 'use' && <p className="mt-1 text-sm text-wb-soft">{IDEAS_COPY.next}</p>}
            <ul className="mt-3 space-y-2">
              {rows.map((i) => (
                <li key={keyOf(i)} className="flex items-center justify-between gap-4 rounded-2xl border border-wb-sand bg-wb-shell px-4 py-3">
                  <span className="min-w-0">
                    <span className="block text-base text-wb-ink break-words">{i.phrase}</span>
                    <span className="block text-sm text-wb-soft break-words">{ideaLine(i)}</span>
                  </span>
                  <button type="button" disabled={busy !== null} aria-label={`Undo: ${ideaName(i)}`} onClick={() => onDecide(i, null)} className={`shrink-0 px-2 py-2.5 ${LINK}`}>
                    Undo
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )
      })}
      {missed && <p className="mt-10 text-sm text-wb-soft">{missed}</p>}
    </>
  )
}
