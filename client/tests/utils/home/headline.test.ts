import { describe, expect, it } from 'vitest'
import type { Plant } from '../../../src/types/plant'
import { headlineWords } from '../../../src/utils/home/headline'
import { homeRooms } from '../../../src/utils/home/rooms'
import { plantRecord, spaceRecord } from '../../helpers/records'

function wordsFor(plants: Partial<Plant>[], streak = 0): string[] {
  const records = plants.map((plant, index) => plantRecord({ id: index + 1, ...plant }))
  const { lead, emphasis, hasLate, detail } = headlineWords(homeRooms([spaceRecord()], records), streak)
  const lateness = hasLate ? 'late' : 'on time'
  return [`${lead} ${emphasis}`, lateness, detail]
}

const due: Partial<Plant> = { care_due: ['water'], days_until_water: 0 }
const late: Partial<Plant> = { care_due: ['water'], days_until_water: -2 }
const heldForRain: Partial<Plant> = { left_to_rain: true, days_until_water: -1, days_until_feed: null }

describe('headlineWords', () => {
  it.each<[string, Partial<Plant>[], string[]]>([
    ['one due', [due], ['Monty needs you', 'on time', 'All due today, none overdue.']],
    ['one late', [late], ['Monty needs you', 'late', 'One is overdue.']],
    ['three, two late', [late, late, due], ['Three plants need you', 'late', '2 are overdue.']],
    ['nine', Array(9).fill(due), ['Nine plants need you', 'on time', 'All due today, none overdue.']],
    ['ten', Array(10).fill(due), ['10 plants need you', 'on time', 'All due today, none overdue.']],
    ['none, care tomorrow', [{ days_until_water: 1 }], ['Nothing needs you', 'on time', 'Next up: Monty, tomorrow.']],
    [
      'none, the nearer feed',
      [{ days_until_water: 6, days_until_feed: 4 }],
      ['Nothing needs you', 'on time', 'Next up: Monty, in 4 days.'],
    ],
    ['only a held one', [heldForRain], ['Nothing needs you', 'on time', 'Nothing scheduled yet.']],
    ['no plants', [], ['Nothing needs you', 'on time', 'Nothing scheduled yet.']],
  ])('%s', (_case, plants, expected) => {
    expect(wordsFor(plants)).toEqual(expected)
  })

  it('breaks a tie for next up by name', () => {
    const plants = [
      { nickname: 'Willow', days_until_water: 2 },
      { nickname: 'Ash', days_until_water: 2 },
    ]
    expect(wordsFor(plants)[2]).toBe('Next up: Ash, in 2 days.')
  })

  it.each([
    [2, [due], 'All due today, none overdue.'],
    [3, [due], 'All due today, none overdue. Your 3-day care streak is still alive.'],
    [9, [{ days_until_water: 1 }], 'Next up: Monty, tomorrow.'],
  ])('with a streak of %i', (streak, plants, detail) => {
    expect(wordsFor(plants, streak)[2]).toBe(detail)
  })
})
