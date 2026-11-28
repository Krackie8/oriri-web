/** Styles and small pieces shared by the Catalogue review views. The styles are EventsScreen's. */
import React, { useLayoutEffect, useRef, useState } from 'react'
import type { AdminClient, Live } from '../../wellness/functionClient/admin'
import type { Result } from '../../wellness/functionClient/types'

export const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C98A90]'
export const PILL = `rounded-full px-6 py-2.5 text-base text-white disabled:opacity-60 ${FOCUS} focus-visible:ring-offset-2`
export const QUIET = `rounded-full border border-wb-sand px-5 py-2 text-base text-wb-ink disabled:opacity-60 ${FOCUS}`
export const FIELD = `w-full rounded-2xl border border-wb-sand bg-wb-shell px-4 py-2.5 text-base text-wb-ink placeholder:text-wb-taupe ${FOCUS}`
export const BLUSH = { backgroundColor: '#C98A90' }
export const LINK = `text-sm text-wb-taupe underline underline-offset-4 rounded ${FOCUS}`
export const TRY_AGAIN = "That didn't work. Try again."

export type Guarded = <T>(ask: () => Promise<T>) => Promise<{ stale: true } | { stale: false; value: T }>

/** What a card needs from the screen. */
export interface CardContext {
  client: AdminClient
  guarded: Guarded
  /** The kept Live answer for a place; asks Google only the first time, or when `again` is set. */
  live: (placeId: string, again?: boolean) => Promise<Live | null>
  /** Sends a decision. On success the screen moves on and returns null; otherwise the words to show. */
  decide: (call: () => Promise<Result<void>>, message: string, undo: UndoOf) => Promise<string | null>
}

/** What Undo takes back. */
export type UndoOf =
  | { target: 'place'; placeId: string }
  | { target: 'place_activity'; placeId: string; itemId: string }
  | { target: 'event'; itemId: string }
  | { target: 'content'; contentId: string }

export function BackLink({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={`text-base text-wb-taupe rounded ${FOCUS}`}>
      ← {label}
    </button>
  )
}

/** The card's caption row: back to the list, and where she is in the group. */
export function CardTop({ back, onBack, position }: { back: string; onBack: () => void; position: string | null }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <BackLink label={back} onClick={onBack} />
      {position && <span className="text-sm text-wb-taupe">{position}</span>}
    </div>
  )
}

/**
 * The bar that stays at the bottom of the screen while she scrolls the card.
 * Fixed, not sticky: the site's global `overflow-x: hidden` on html and body makes them scroll
 * containers, which stops `position: sticky` from sticking to the screen. A spacer of the bar's
 * own height keeps the end of the card clear of it.
 */
export function BottomBar({ children, problem }: { children: React.ReactNode; problem?: string | null }) {
  const bar = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState(0)
  useLayoutEffect(() => {
    const el = bar.current
    if (!el) return
    const measure = () => setHeight(el.getBoundingClientRect().height)
    measure()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    ro?.observe(el)
    return () => ro?.disconnect()
  }, [])
  return (
    <>
      <div aria-hidden className="mt-10" style={{ height }} />
      <div ref={bar} className="fixed inset-x-0 bottom-0 z-10 border-t border-wb-sand bg-wb-paper">
        <div className="mx-auto max-w-3xl px-6 pb-[max(env(safe-area-inset-bottom),16px)] pt-3">
          {problem && (
            <p role="alert" className="mb-3 text-base text-wb-ink">
              {problem}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-end gap-3">{children}</div>
        </div>
      </div>
    </>
  )
}

export function Field({ label, error, children }: { label: string; error?: string | null; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-sm text-wb-taupe">{label}</span>
      <span className="mt-1 block">{children}</span>
      {error && (
        <span role="alert" className="mt-1 block text-sm text-wb-ink">
          {error}
        </span>
      )}
    </label>
  )
}

export function ExtLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={LINK}>
      {children}
    </a>
  )
}

export const mapsLink = (p: { lat: number; lng: number }) => `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`
