import { describe, expect, it } from 'vitest'
import type { Plant } from '../../../src/types/plant'
import { careLine, stateLine, whereLine } from '../../../src/utils/care/status'
import { plantRecord, spaceRecord, speciesRecord } from '../../helpers/records'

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

describe('stateLine', () => {
  it.each<[string, Partial<Plant>]>([
    ['Thriving · water in 5 days · feed in 20 days', {}],
    ['Thriving · water in 1 day · feed in 1 day', { days_until_water: 1, days_until_feed: 1 }],
    [
      'Struggling · water 2 days overdue · feed in 9 days',
      { health_state: 'struggling', days_until_water: -2, days_until_feed: 9 },
    ],
    [
      'Thirsty · water due today · feed due today',
      { health_state: 'thirsty', days_until_water: 0, days_until_feed: 0 },
    ],
    [
      'Watchful · water in 3 days · feed 1 day overdue',
      { health_state: 'watchful', days_until_water: 3, days_until_feed: -1 },
    ],
    ['Thriving · water in 4 days', { days_until_water: 4, days_until_feed: null }],
    ['Recovering', { health_state: 'recovering', days_until_water: null, days_until_feed: null }],
    ['Thriving', { days_until_water: null, days_until_feed: 6 }],
    ['Thriving · skipping water · rain expected · feed in 20 days', { left_to_rain: true, days_until_water: 0 }],
    [
      'Thriving · skipping water · rain expected',
      { left_to_rain: true, days_until_water: null, days_until_feed: null },
    ],
  ])('%s', (line, plant) => {
    expect(stateLine(plantRecord(plant))).toBe(line)
  })
})

describe('whereLine', () => {
  it('names the species, the room as displayed and the nature', () => {
    const plant = plantRecord({
      space: spaceRecord({ name: 'living ROOM' }),
      species: speciesRecord({ common_name: 'Swiss cheese plant', personality: 'dramatic' }),
    })

    expect(whereLine(plant)).toBe('Swiss cheese plant · Living Room · Dramatic by nature')
  })

  it('names the room alone for a plant with no species', () => {
    expect(whereLine(plantRecord({ species: null, space: spaceRecord({ name: 'kitchen' }) }))).toBe('Kitchen')
  })
})
