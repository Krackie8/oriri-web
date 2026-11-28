/** The card for held content: its title, kind and source, why the check held it, and Remove or Release. */
import React, { useState } from 'react'
import type { ListContent } from '../../wellness/functionClient/admin'
import { doneMessage } from '../catalogueView'
import { BLUSH, BottomBar, CardTop, ExtLink, PILL, QUIET, type CardContext } from './shared'

interface Props { ctx: CardContext; row: ListContent; back: string; position: string | null; onBack: () => void }

export default function ContentCardView({ ctx, row, back, position, onBack }: Props) {
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const decide = async (decision: 'released' | 'removed') => {
    setBusy(true)
    setProblem(null)
    const p = await ctx.decide(() => ctx.client.decideContent(row.id, { decision }), doneMessage(row.title, decision, 0), { target: 'content', contentId: row.id })
    setBusy(false)
    setProblem(p)
  }

  return (
    <div>
      <CardTop back={back} onBack={onBack} position={position} />
      <h1 className="mt-5 text-2xl sm:text-3xl text-wb-ink break-words">{row.title}</h1>
      <p className="mt-2 text-base text-wb-soft">{row.kind}</p>
      <p className="mt-2">
        <ExtLink href={row.url}>Open it</ExtLink>
      </p>
      {row.heldBecause && (
        <section className="mt-8">
          <h2 className="text-lg text-wb-ink">Why it was held</h2>
          <p className="mt-2 text-base text-wb-ink break-words">{row.heldBecause}</p>
        </section>
      )}
      <BottomBar problem={problem}>
        <button type="button" disabled={busy} onClick={() => void decide('removed')} className={QUIET}>
          Remove
        </button>
        <button type="button" disabled={busy} onClick={() => void decide('released')} className={PILL} style={BLUSH}>
          Release
        </button>
      </BottomBar>
    </div>
  )
}
