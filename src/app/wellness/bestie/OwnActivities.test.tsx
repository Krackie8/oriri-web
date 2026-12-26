import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { JournalEntry } from '../functionClient'

vi.mock('../functionClient', () => ({ functionClient: { bestie: {} } }))
import { OwnActivities, OwnBox, OwnCard, mergeEntries, newId } from './OwnActivities'

const noop = () => {}
const box = (text: string, over = {}) => renderToStaticMarkup(<OwnBox text={text} busy={false} note={null} onText={noop} onPick={noop} {...over} />)
const entry: JournalEntry = { completionId: 'o1', title: 'Padel <b>with</b> friends', pillars: ['meet_up'], reflection: null, completedAt: '2026-12-26T05:00:00Z', photoUrl: null, own: true }
const card = (over: Partial<JournalEntry> = {}, note: string | null = null) => renderToStaticMarkup(<OwnCard entry={{ ...entry, ...over }} busy={false} note={note} onUndo={noop} onPhoto={noop} />)

describe('the box', () => {
  it('is one field until she types, then the four Pillars in order', () => {
    expect(box('')).not.toContain('Tap where it fits best')
    expect(box('   ')).not.toContain('<button')
    const html = box('padel')
    expect([...html.matchAll(/(Move|Meal|Me Time|Meet)<\/button>/g)].map((m) => m[1])).toEqual(['Move', 'Meal', 'Me Time', 'Meet'])
    expect(html).toContain('maxLength="80"')
  })
  it('says when it did not save, and keeps her words', () => {
    const html = box('padel', { note: 'That didn’t save. Tap a Pillar to try again.' })
    expect(html).toContain('value="padel"')
    expect(html).toContain('role="alert"')
  })
})

describe('one she added', () => {
  it('shows her words as text, her Pillar, a photo and Undo', () => {
    const html = card()
    expect(html).toContain('Padel &lt;b&gt;with&lt;/b&gt; friends')
    for (const t of ['Meet', 'Add a photo', 'Undo']) expect(html).toContain(t)
    expect(card({ photoUrl: 'blob:x' })).toContain('Change photo')
  })
  it('masks her words and photo from session recordings', () => {
    const masked = card({ photoUrl: 'blob:x' }).match(/data-clarity-mask="true"/g)
    expect(masked).toHaveLength(2)
    expect(box('padel')).toContain('data-clarity-mask="true"')
  })
})

describe('the section', () => {
  it('starts as its question and an empty box, and repeats no reassurance', () => {
    const html = renderToStaticMarkup(<OwnActivities reloadKey={0} onSaved={noop} onChanged={noop} />)
    expect(html).toContain('Done something else today?')
    expect(html).not.toMatch(/only you|points/i)
  })
})

describe('a list that arrives late', () => {
  const e = (id: string, photoUrl: string | null = null): JournalEntry => ({ ...entry, completionId: id, photoUrl })
  it('never drops what she just saved, nor brings back what she undid, and its photos win', () => {
    expect(mergeEntries([e('new'), e('old', 'blob:x')], [e('old'), e('gone')], new Set(['new']), new Set(['gone']))).toEqual([e('old'), e('new')])
  })
})

describe('newId', () => {
  afterEach(() => vi.unstubAllGlobals())
  const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
  it('is an id the server accepts, on an older phone too', () => {
    expect(newId()).toMatch(V4)
    const real = globalThis.crypto
    vi.stubGlobal('crypto', { getRandomValues: (a: Uint8Array) => real.getRandomValues(a) })
    expect(newId()).toMatch(V4)
    expect(newId()).not.toBe(newId())
  })
})
