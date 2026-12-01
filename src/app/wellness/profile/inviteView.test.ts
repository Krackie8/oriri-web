import { describe, expect, it } from 'vitest'
import { joinedLine, RESET_WARNING } from './inviteView'

describe('joinedLine', () => {
  it('says so when no one has joined yet', () => {
    expect(joinedLine(0)).toBe('No one has joined through your link yet.')
  })
  it('is singular for one', () => {
    expect(joinedLine(1)).toBe('1 woman joined through your link.')
  })
  it('is plural for more', () => {
    expect(joinedLine(3)).toBe('3 women joined through your link.')
  })
})

describe('RESET_WARNING', () => {
  it('says the old link stops and joiners stay counted', () => {
    expect(RESET_WARNING).toBe('Your old link will stop working. Women who already joined stay counted.')
  })
})
