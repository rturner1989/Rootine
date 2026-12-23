import { describe, expect, it } from 'vitest'
import { numberWord } from '../../src/utils/numberWord'

describe('numberWord', () => {
  it.each([
    [0, 'no'],
    [1, 'one'],
    [9, 'nine'],
    [10, '10'],
  ])('writes %i as "%s"', (count, expected) => {
    expect(numberWord(count)).toBe(expected)
  })
})
