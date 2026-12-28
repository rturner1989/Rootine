import { describe, expect, it } from 'vitest'
import { calloutOf, plantButtonName } from '../../../src/utils/house/callout'
import { plantRecord } from '../../helpers/records'

describe('calloutOf', () => {
  it.each([
    [
      'water 2 days late with feed due today',
      { care_due: ['water', 'feed'] as const, days_until_water: -2, days_until_feed: 0 },
      { words: '2 days overdue', look: 'overdue' },
    ],
    [
      'water 1 day late and feed 3 days late',
      { care_due: ['water', 'feed'] as const, days_until_water: -1, days_until_feed: -3 },
      { words: '3 days overdue', look: 'overdue' },
    ],
    [
      'one day late',
      { care_due: ['water'] as const, days_until_water: -1 },
      { words: '1 day overdue', look: 'overdue' },
    ],
    [
      'both due today',
      { care_due: ['water', 'feed'] as const, days_until_water: 0, days_until_feed: 0 },
      { words: 'water and feed today', look: 'due' },
    ],
    ['water due today', { care_due: ['water'] as const, days_until_water: 0 }, { words: 'water today', look: 'due' }],
    [
      'left to the rain with feed due today',
      { care_due: ['feed'] as const, days_until_feed: 0, left_to_rain: true },
      { words: 'feed today', look: 'due' },
    ],
  ])('%s', (_case, fields, expected) => {
    expect(calloutOf(plantRecord({ ...fields, care_due: [...fields.care_due] }))).toEqual(expected)
  })

  it('says nothing for a plant with nothing due, left to the rain or not: only plants with care due are on the house', () => {
    expect(calloutOf(plantRecord({ care_due: [], left_to_rain: false }))).toBeNull()
    expect(calloutOf(plantRecord({ care_due: [], left_to_rain: true }))).toBeNull()
  })
})

describe('plantButtonName', () => {
  it('names a plant by its state alone when it has nothing to say', () => {
    expect(plantButtonName(plantRecord({ nickname: 'Penny', health_state: 'thriving' }))).toBe('Penny, thriving')
  })

  it('adds the callout when it has one', () => {
    const late = plantRecord({
      nickname: 'Monty',
      health_state: 'struggling',
      care_due: ['water'],
      days_until_water: -2,
    })
    expect(plantButtonName(late)).toBe('Monty, struggling, 2 days overdue')
  })
})
