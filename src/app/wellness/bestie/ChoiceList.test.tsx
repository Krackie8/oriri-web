import type { ReactElement, ReactNode } from 'react'
import { Children, isValidElement } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { ChoiceList } from './ChoiceList'

const options = [
  { id: 'a', title: 'Fresh juice', meta: '15 min', why: 'You asked for Meal.' },
  { id: 'b', title: 'Mezze plate', meta: '20 min · light', why: 'Nothing to cook.' },
]

/** Every button in what it draws, with its words. */
const buttons = (node: ReactNode): { text: string; props: Record<string, any> }[] => {
  const words = (n: ReactNode): string => Children.toArray(n).map((c) => (isValidElement(c) ? words((c as ReactElement<any>).props.children) : String(c))).join(' ')
  return Children.toArray(node).flatMap((c) => {
    if (!isValidElement(c)) return []
    const props = (c as ReactElement<any>).props
    return c.type === 'button' ? [{ text: words(props.children), props }] : buttons(props.children)
  })
}

describe('ChoiceList', () => {
  it('has a Choose for each option, then None of these today', () => {
    const onPick = vi.fn(), onNone = vi.fn()
    const bs = buttons(ChoiceList({ options, onPick, onNone }))
    expect(bs.map((b) => b.text.includes('Choose'))).toEqual([true, true, false])
    expect(bs[0].text).toContain('Fresh juice')
    expect(bs[2].text).toBe('None of these today')
    bs[1].props.onClick()
    expect(onPick.mock.calls).toEqual([['b']])
    bs[2].props.onClick()
    expect(onNone).toHaveBeenCalledTimes(1)
  })
  it('has no last row when there is nothing to turn down', () => {
    expect(buttons(ChoiceList({ options, onPick: vi.fn() }))).toHaveLength(2)
  })
  it('shows a reason only where one is given', () => {
    expect(buttons(ChoiceList({ options: [{ id: 'a', title: 'Fresh juice', meta: '15 min' }], onPick: vi.fn() }))[0].text).not.toContain('·')
    expect(buttons(ChoiceList({ options, onPick: vi.fn() }))[0].text).toContain('15 min · You asked for Meal.')
  })
  it('while Bestie saves, a second tap does nothing and the button keeps the focus', () => {
    const onPick = vi.fn(), onNone = vi.fn()
    for (const b of buttons(ChoiceList({ options, onPick, onNone, busy: true }))) {
      expect(b.props['aria-disabled']).toBe(true)
      expect(b.props.disabled).toBeUndefined() // a disabled button would drop the focus
      b.props.onClick()
    }
    expect(onPick).not.toHaveBeenCalled()
    expect(onNone).not.toHaveBeenCalled()
  })
})
