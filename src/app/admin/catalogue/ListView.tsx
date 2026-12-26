/** The list: how much is waiting, grouped by kind, oldest first. Stored data only; it never calls Google. */
import React from 'react'
import type { ReviewList } from '../../wellness/functionClient/admin'
import { activityRowLine, contentRowLine, eventRowLine, foundLine, groupHeading, placeRowLine, toReviewLine, type GroupKey } from '../catalogueView'
import { findsOf, groupOf, keyOf, nameOf, type Find } from './finds'
import { EMPTY_REVIEW } from './intake'
import { FOCUS, QUIET } from './shared'

const GROUP_LABELS: Record<GroupKey, string> = {
  places: 'New places',
  activities: 'New activities at your places',
  events: 'New events',
  content: 'Held content',
}
const GROUPS: GroupKey[] = ['places', 'activities', 'events', 'content']

const tileWord = (f: Find): string => (f.kind === 'place' ? 'Place' : f.kind === 'activity' ? 'Activity' : f.kind === 'event' ? 'Event' : f.row.kind)
const lineOf = (f: Find): string =>
  f.kind === 'place' ? placeRowLine(f.row) : f.kind === 'activity' ? activityRowLine(f.row) : f.kind === 'event' ? eventRowLine(f.row) : contentRowLine(f.row)

interface Props { list: ReviewList; showRun: boolean; onOpen: (f: Find) => void; onRun: () => void; onAdd: () => void; onTrusted: () => void; onDemand: () => void; onIdeas: () => void }

export default function ListView({ list, showRun, onOpen, onRun, onAdd, onTrusted, onDemand, onIdeas }: Props) {
  const finds = findsOf(list)
  // The date line names the runs behind the waiting finds; with only held content waiting, it's left out.
  const found = finds.some((f) => f.kind !== 'content') ? foundLine(list.runs) : null
  return (
    <div>
      {finds.length === 0 ? (
        <>
          <h1 className="text-2xl sm:text-3xl text-wb-ink">Catalogue</h1>
          <p className="mt-6 text-base text-wb-soft">{EMPTY_REVIEW}</p>
        </>
      ) : (
        <>
          <p className="text-sm text-wb-taupe">Catalogue</p>
          <h1 className="mt-2 text-2xl sm:text-3xl text-wb-ink">{toReviewLine(list.total)}</h1>
          {found && <p className="mt-2 text-base text-wb-soft">{found}</p>}
        </>
      )}

      {finds.length > 0 &&
        GROUPS.map((g) => {
          const rows = finds.filter((f) => groupOf(f) === g)
          if (rows.length === 0) return null
          return (
            <section key={g} className="mt-10">
              <h2 className="text-sm text-wb-taupe">{groupHeading(GROUP_LABELS[g], rows.length)}</h2>
              <ul className="mt-3 space-y-3">
                {rows.map((f) => (
                  <li key={keyOf(f)}>
                    <button
                      type="button"
                      onClick={() => onOpen(f)}
                      className={`flex w-full items-center gap-4 rounded-2xl border border-wb-sand bg-wb-shell px-4 py-3 text-left hover:border-wb-taupe ${FOCUS}`}
                    >
                      <span aria-hidden className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-wb-stone px-1 text-center text-sm text-wb-taupe">
                        {tileWord(f)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-baseline gap-x-2">
                          <span className="text-base text-wb-ink break-words">{nameOf(f)}</span>
                          {f.kind === 'place' && <span className="rounded-full border border-wb-sand px-2.5 text-sm text-wb-taupe">New</span>}
                        </span>
                        {lineOf(f) && <span className="block text-sm text-wb-soft break-words">{lineOf(f)}</span>}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )
        })}

      <div className="mt-10 flex flex-wrap gap-3">
        <button type="button" onClick={onIdeas} className={QUIET}>
          Ideas from Members
        </button>
        <button type="button" onClick={onAdd} className={QUIET}>
          Add a place
        </button>
        <button type="button" onClick={onTrusted} className={QUIET}>
          Went in without you
        </button>
        <button type="button" onClick={onDemand} className={QUIET}>
          Demand and prices
        </button>
        {showRun && (
          <button type="button" onClick={onRun} className={QUIET}>
            Latest run
          </button>
        )}
      </div>
    </div>
  )
}
