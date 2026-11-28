import { describe, expect, it } from 'vitest'
import { keptLive } from './liveKept'

const answer = Promise.resolve({ state: 'notConnected' } as const)

describe('keptLive', () => {
  it('keeps answers while the session counter is the same, even across screens', () => {
    keptLive(1).set('a', answer)
    expect(keptLive(1).get('a')).toBe(answer)
  })
  it('drops everything when the session counter changes', () => {
    keptLive(2).set('a', answer)
    expect(keptLive(3).size).toBe(0)
    expect(keptLive(3).get('a')).toBeUndefined()
  })
})
