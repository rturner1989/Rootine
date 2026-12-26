import { describe, expect, it } from 'vitest'
import { plantAgeLabel } from '../../../src/utils/plant/age'

const NOW = new Date('2026-12-17T12:00:00Z')

describe('plantAgeLabel', () => {
  it.each([
    ['2026-12-17T08:00:00Z', '1 day'],
    ['2026-12-14', '3 days'],
    ['2026-11-26', '3 weeks'],
    ['2026-10-01', '2 months'],
    ['2026-01-18', '10 months'],
    ['2025-12-17', '1 yr'],
    ['2025-09-10', '1 yr 3 mo'],
    ['2024-12-01', '2 yrs'],
    ['2023-06-17', '3 yrs 6 mo'],
  ])('labels a plant from %s as "%s"', (anchor, expected) => {
    expect(plantAgeLabel(anchor, NOW)).toBe(expected)
  })

  it('does not count a month until its day comes round', () => {
    expect(plantAgeLabel('2025-12-18', NOW)).toBe('11 months')
  })
})
