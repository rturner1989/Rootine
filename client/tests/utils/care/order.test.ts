import { describe, expect, it } from 'vitest'
import { byCareNeeded } from '../../../src/utils/care/order'
import { plantRecord } from '../../helpers/records'

describe('byCareNeeded', () => {
  it('puts the latest care first, then due today, then the rest by name', () => {
    const plants = [
      plantRecord({ nickname: 'Rested' }),
      plantRecord({ nickname: 'Held for rain', days_until_water: -4, left_to_rain: true }),
      plantRecord({ nickname: 'Due today', care_due: ['water'], days_until_water: 0 }),
      plantRecord({ nickname: 'Hungry a day', care_due: ['water', 'feed'], days_until_water: 0, days_until_feed: -1 }),
      plantRecord({ nickname: 'Another due today', care_due: ['feed'], days_until_feed: 0 }),
      plantRecord({ nickname: 'Dry two days', care_due: ['water'], days_until_water: -2 }),
    ]

    expect(plants.sort(byCareNeeded).map((plant) => plant.nickname)).toEqual([
      'Dry two days',
      'Hungry a day',
      'Another due today',
      'Due today',
      'Held for rain',
      'Rested',
    ])
  })

  it('ignores a held watering when only the feed is due', () => {
    const heldAndHungry = plantRecord({
      nickname: 'Held',
      care_due: ['feed'],
      days_until_water: -9,
      days_until_feed: 0,
    })
    const late = plantRecord({ nickname: 'Late', care_due: ['water'], days_until_water: -1 })

    expect([heldAndHungry, late].sort(byCareNeeded)[0]).toBe(late)
  })
})
