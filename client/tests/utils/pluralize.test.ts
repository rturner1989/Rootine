import { describe, expect, it } from 'vitest'
import { pluralize } from '../../src/utils/pluralize'

describe('pluralize', () => {
  it.each([
    [0, '0 plants'],
    [1, '1 plant'],
    [2, '2 plants'],
  ])('counts %i as "%s"', (count, expected) => {
    expect(pluralize(count, 'plant')).toBe(expected)
  })

  it('takes an irregular plural', () => {
    expect(pluralize(3, 'cactus', 'cacti')).toBe('3 cacti')
  })
})
