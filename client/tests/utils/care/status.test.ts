import { describe, expect, it } from 'vitest'
import type { Plant } from '../../../src/types/plant'
import { careLine } from '../../../src/utils/care/status'
import { plantRecord } from '../../helpers/records'

const both: Partial<Plant> = { care_due: ['water', 'feed'] }

describe('careLine', () => {
  it.each<[string, Partial<Plant>]>([
    ['Water · 2 days overdue', { care_due: ['water'], days_until_water: -2 }],
    ['Water · 1 day overdue', { care_due: ['water'], days_until_water: -1 }],
    ['Water · due today', { care_due: ['water'], days_until_water: 0 }],
    ['Feed · due today', { care_due: ['feed'], days_until_feed: 0 }],
    ['Feed · due today', { care_due: ['feed'], days_until_feed: 0, left_to_rain: true, days_until_water: -1 }],
    ['Water and feed · due today', { ...both, days_until_water: 0, days_until_feed: 0 }],
    ['Water 2 days overdue · feed due', { ...both, days_until_water: -2, days_until_feed: 0 }],
    ['Feed 3 days overdue · water due', { ...both, days_until_water: -1, days_until_feed: -3 }],
    ['Skipping water · rain expected', { left_to_rain: true, days_until_water: 0 }],
    ['Water in 5 days', { days_until_water: 5, days_until_feed: 20 }],
    ['Feed in 1 day', { days_until_water: 5, days_until_feed: 1 }],
    ['Nothing scheduled yet', { days_until_water: null, days_until_feed: null }],
  ])('%s', (line, plant) => {
    expect(careLine(plantRecord(plant))).toBe(line)
  })
})
