import { describe, expect, it } from 'vitest'
import { usePasswordStrength } from '../../src/hooks/usePasswordStrength'

describe('usePasswordStrength', () => {
  it.each([
    ['', 0, null],
    ['short', 0, 'bg-coral'],
    ['longenough', 1, 'bg-coral'],
    ['LongEnough', 2, 'bg-sunshine'],
    ['LongEnough9', 3, 'bg-leaf'],
    ['LongEnough9!', 4, 'bg-emerald'],
  ])('scores %j as %i', (password, strength, barClass) => {
    expect(usePasswordStrength(password)).toEqual({ strength, barClass })
  })

  it('counts a digit and a symbol without the length', () => {
    expect(usePasswordStrength('a1!').strength).toBe(2)
  })
})
