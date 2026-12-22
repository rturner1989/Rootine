import { describe, expect, it } from 'vitest'
import { sortedOrNull } from '../../src/utils/sortedOrNull'

describe('sortedOrNull', () => {
  it('sorts numbers by size, not as text', () => {
    expect(sortedOrNull([10, 9, 100, 1])).toEqual([1, 9, 10, 100])
  })

  it('sorts strings alphabetically', () => {
    expect(sortedOrNull(['water', 'feed', 'photo'])).toEqual(['feed', 'photo', 'water'])
  })

  it('leaves the array it was given alone', () => {
    const plantIds = [3, 1, 2]
    sortedOrNull(plantIds)
    expect(plantIds).toEqual([3, 1, 2])
  })

  it.each([[[]], [null], [undefined]])('returns null for %j', (values) => {
    expect(sortedOrNull(values)).toBeNull()
  })
})
