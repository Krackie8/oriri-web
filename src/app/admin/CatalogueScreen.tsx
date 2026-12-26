/**
 * Catalogue review: Ren's list of what the daily sweep found, a card per find, and the latest run.
 * - After a decision the next find opens (same group, then the next group); with nothing left, the list.
 * - The list is asked for again after every decision and every undo, so the count is always the server's.
 * - A dark message confirms each decision for 8 seconds, with Undo.
 * - Each place's live Google answer is kept in memory for the signed-in session (see liveKept), even
 *   across leaving and coming back; reopening a card makes no call. Only Try again (after "didn't load") asks again. Nothing goes to browser storage.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { adminClient } from '../wellness/functionClient/adminClient'
import { catalogueProblem, type AdminClient, type LatestRun, type Live, type ReviewList, type UndoIds, type UndoTarget } from '../wellness/functionClient/admin'
import { positionLine, toReviewLine } from './catalogueView'
import { keptLive } from './catalogue/liveKept'
import ActivityCardView from './catalogue/ActivityCardView'
import ContentCardView from './catalogue/ContentCardView'
import EventCardView from './catalogue/EventCardView'
import DemandView from './catalogue/DemandView'
import IdeasView from './catalogue/IdeasView'
import IntakeView from './catalogue/IntakeView'
import ListView from './catalogue/ListView'
import PlaceCardView from './catalogue/PlaceCardView'
import RunView from './catalogue/RunView'
import TrustedView from './catalogue/TrustedView'
import { findsOf, groupOf, keyOf, nextFind, positionOf, type Find } from './catalogue/finds'
import { BLUSH, FOCUS, PILL, TRY_AGAIN, type CardContext, type UndoOf } from './catalogue/shared'

const MESSAGE_MS = 8000
const UNAVAILABLE: Live = { state: 'unavailable' }

interface Props {
  /** The current session counter; an answer for an older session is dropped. */
  currentGen: () => number
  /** Lets a harness hand in a fake client. */
  client?: AdminClient
}

type Load = { kind: 'loading' } | { kind: 'error' } | { kind: 'ready'; list: ReviewList }
type View = { kind: 'list' } | { kind: 'find'; find: Find; opened: number } | { kind: 'run'; run: LatestRun } | { kind: 'intake' } | { kind: 'trusted' } | { kind: 'demand' } | { kind: 'ideas' }
type Message = { text: string; undo: { of: UndoOf; find: Find } | null; id: number }

function undoArgs(u: UndoOf): [UndoTarget, UndoIds] {
  switch (u.target) {
    case 'place': return ['place', { placeId: u.placeId }]
    case 'place_activity': return ['place_activity', { placeId: u.placeId, itemId: u.itemId }]
    case 'event': return ['event', { itemId: u.itemId }]
    case 'content': return ['content', { contentId: u.contentId }]
  }
}

export default function CatalogueScreen({ currentGen, client = adminClient }: Props) {
  const [load, setLoad] = useState<Load>({ kind: 'loading' })
  const [run, setRun] = useState<LatestRun | null>(null)
  const [view, setView] = useState<View>({ kind: 'list' })
  const [message, setMessage] = useState<Message | null>(null)
  const [undoBusy, setUndoBusy] = useState(false)
  const alive = useRef(true)
  const finds = useRef<Find[]>([])
  const viewRef = useRef(view)
  viewRef.current = view
  const opened = useRef(0)
  const messageId = useRef(0)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const undoing = useRef(false)

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      if (timer.current) clearTimeout(timer.current)
    }
  }, [])

  const guarded = useCallback(
    async <T,>(ask: () => Promise<T>): Promise<{ stale: true } | { stale: false; value: T }> => {
      const g = currentGen()
      const value = await ask()
      return !alive.current || g !== currentGen() ? { stale: true } : { stale: false, value }
    },
    [currentGen],
  )

  /** Asks for the list; returns it, or null when it failed or the answer is stale.
   *  Only the latest request's answer is shown, so overlapping reloads can't leave an older count on screen. */
  const listAsk = useRef(0)
  const reloadList = useCallback(
    async (showLoading: boolean): Promise<ReviewList | null> => {
      const ask = ++listAsk.current
      if (showLoading) setLoad({ kind: 'loading' })
      const a = await guarded(() => client.catalogueReview())
      if (a.stale) return null
      const latest = ask === listAsk.current
      if (a.value.ok) {
        if (latest) {
          finds.current = findsOf(a.value.data)
          setLoad({ kind: 'ready', list: a.value.data })
        }
        return a.value.data
      }
      if (showLoading && latest) setLoad({ kind: 'error' })
      return null
    },
    [client, guarded],
  )

  /** The latest run, or null when there has never been one (or it didn't load): the button is hidden. */
  const reloadRun = useCallback(async (): Promise<LatestRun | null> => {
    const a = await guarded(() => client.latestRun())
    if (a.stale) return null
    const r = a.value.ok ? a.value.data : null
    setRun(r)
    return r
  }, [client, guarded])

  useEffect(() => {
    void reloadList(true)
    void reloadRun()
  }, [reloadList, reloadRun])

  const say = useCallback((text: string, undo: Message['undo']) => {
    if (timer.current) clearTimeout(timer.current)
    messageId.current += 1
    const id = messageId.current
    setMessage({ text, undo, id })
    timer.current = setTimeout(() => {
      // An undo that is still on its way keeps the message until it answers.
      if (undoing.current) return
      setMessage((m) => (m?.id === id ? null : m))
    }, MESSAGE_MS)
  }, [])

  const open = useCallback((f: Find | null) => {
    opened.current += 1
    setView(f ? { kind: 'find', find: f, opened: opened.current } : { kind: 'list' })
    window.scrollTo(0, 0)
  }, [])

  const live = useCallback(
    async (placeId: string, again = false): Promise<Live | null> => {
      const g = currentGen()
      const store = keptLive(g)
      let kept = again ? undefined : store.get(placeId)
      if (!kept) {
        kept = client.placeLive(placeId).then((r) => (r.ok ? r.data : UNAVAILABLE), () => UNAVAILABLE)
        store.set(placeId, kept)
      }
      const answer = await kept
      return alive.current && g === currentGen() ? answer : null
    },
    [client, currentGen],
  )

  const decide = useCallback<CardContext['decide']>(
    async (call, text, undoOf) => {
      const v = viewRef.current
      if (v.kind !== 'find') return null
      const current = v.find
      const before = finds.current
      // Ren may go back or open another find while this is in flight: only move on if she's still here.
      const stillHere = () => {
        const now = viewRef.current
        return now.kind === 'find' && now.opened === v.opened
      }
      const a = await guarded(call)
      if (a.stale) return null
      if (a.value.ok) {
        // Say so and move on at once; the list is refreshed behind her, and the count is the server's.
        const after = before.filter((f) => keyOf(f) !== keyOf(current))
        say(text, { of: undoOf, find: current })
        if (stillHere()) open(nextFind(current, before, after))
        void reloadList(false)
        return null
      }
      const fresh = await reloadList(false)
      const after = fresh ? findsOf(fresh) : before.filter((f) => keyOf(f) !== keyOf(current))
      const problem = catalogueProblem(a.value.error) ?? TRY_AGAIN
      // Decided elsewhere: it's no longer waiting, so move on and say why.
      if (fresh && !after.some((f) => keyOf(f) === keyOf(current))) {
        say(problem, null)
        if (stillHere()) open(nextFind(current, before, after))
        return null
      }
      // She has left the card, so its own problem line is gone: say it in the message instead.
      if (!stillHere()) {
        say(problem, null)
        return null
      }
      return problem
    },
    [guarded, open, reloadList, say],
  )

  const undo = async () => {
    const m = message
    if (!m?.undo || undoBusy) return
    setUndoBusy(true)
    undoing.current = true
    const [target, ids] = undoArgs(m.undo.of)
    const a = await guarded(() => client.undoDecision(target, ids))
    undoing.current = false
    setUndoBusy(false)
    if (a.stale) return
    if (!a.value.ok) {
      say(catalogueProblem(a.value.error) ?? TRY_AGAIN, null)
      void reloadList(false)
      return
    }
    if (timer.current) clearTimeout(timer.current)
    setMessage(null)
    const fresh = await reloadList(false)
    const back = fresh ? findsOf(fresh).find((f) => keyOf(f) === keyOf(m.undo!.find)) : undefined
    open(back ?? m.undo.find)
  }

  const ctx = useMemo<CardContext>(() => ({ client, guarded, live, decide }), [client, guarded, live, decide])

  const bar = message && (
    <div role="status" className="fixed inset-x-0 top-0 z-40 bg-wb-ink px-4 pb-3 pt-[max(env(safe-area-inset-top),12px)] text-white">
      <div className="mx-auto flex max-w-3xl items-center justify-between gap-4">
        <p className="min-w-0 text-base break-words">{message.text}</p>
        {message.undo && (
          <button type="button" disabled={undoBusy} onClick={() => void undo()} className={`shrink-0 rounded-full border border-white/60 px-4 py-1.5 text-base text-white disabled:opacity-60 ${FOCUS}`}>
            Undo
          </button>
        )}
      </div>
    </div>
  )

  let body: React.ReactNode
  if (load.kind === 'loading') body = <p className="text-base text-wb-soft">One moment…</p>
  else if (load.kind === 'error') {
    body = (
      <div role="alert">
        <p className="text-base text-wb-ink">Couldn't load the catalogue.</p>
        <button type="button" onClick={() => void reloadList(true)} className={`mt-4 ${PILL}`} style={BLUSH}>
          Try again
        </button>
      </div>
    )
  } else if (view.kind === 'intake') {
    body = <IntakeView ctx={ctx} onBack={() => open(null)} />
  } else if (view.kind === 'trusted') {
    body = <TrustedView ctx={ctx} onBack={() => open(null)} />
  } else if (view.kind === 'demand') {
    body = <DemandView ctx={ctx} onBack={() => open(null)} />
  } else if (view.kind === 'ideas') {
    body = <IdeasView ctx={ctx} onBack={() => open(null)} />
  } else if (view.kind === 'run') {
    body = (
      <RunView
        ctx={ctx}
        run={view.run}
        onBack={() => open(null)}
        onChanged={async () => {
          void reloadList(false)
          return reloadRun()
        }}
      />
    )
  } else if (view.kind === 'find') {
    const f = view.find
    const { index, count } = positionOf(f, finds.current)
    const props = { ctx, back: toReviewLine(load.list.total), position: index >= 0 ? positionLine(index, count, groupOf(f)) : null, onBack: () => open(null) }
    const key = `${keyOf(f)}#${view.opened}`
    body =
      f.kind === 'place' ? <PlaceCardView key={key} row={f.row} {...props} />
      : f.kind === 'activity' ? <ActivityCardView key={key} row={f.row} {...props} />
      : f.kind === 'event' ? <EventCardView key={key} row={f.row} {...props} />
      : <ContentCardView key={key} row={f.row} {...props} />
  } else {
    body = <ListView list={load.list} showRun={run !== null} onOpen={open} onRun={() => run && setView({ kind: 'run', run })} onAdd={() => setView({ kind: 'intake' })} onTrusted={() => setView({ kind: 'trusted' })} onDemand={() => setView({ kind: 'demand' })} onIdeas={() => setView({ kind: 'ideas' })} />
  }

  return (
    <>
      {bar}
      {body}
    </>
  )
}
