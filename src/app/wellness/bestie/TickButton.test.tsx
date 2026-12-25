import type { ReactElement } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { TickButton } from './TickButton'

const button = (busy: boolean, onTap = vi.fn()) => ({ onTap, props: (TickButton({ label: 'Mark Juice as done', done: false, busy, waiting: busy, onTap }) as ReactElement<any>).props })

describe('TickButton', () => {
  it('answers a tap', () => {
    const { onTap, props } = button(false)
    props.onClick()
    expect(onTap).toHaveBeenCalledTimes(1)
    expect(props).toMatchObject({ role: 'checkbox', 'aria-checked': false, 'aria-label': 'Mark Juice as done', 'aria-disabled': false })
  })
  it('while Bestie saves, a second tap does nothing and the button keeps the focus', () => {
    const { onTap, props } = button(true)
    props.onClick()
    expect(onTap).not.toHaveBeenCalled()
    expect(props['aria-disabled']).toBe(true)
    expect(props.disabled).toBeUndefined() // a disabled button would drop the focus
  })
})
