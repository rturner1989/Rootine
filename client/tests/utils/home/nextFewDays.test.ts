import { describe, expect, it } from 'vitest'
import type { Plant } from '../../../src/types/plant'
import { type DayRow, finishedChips, nextFewDays } from '../../../src/utils/home/nextFewDays'
import { homeRooms } from '../../../src/utils/home/rooms'
import { plantRecord, spaceRecord } from '../../helpers/records'

const WEDNESDAY = '2026-12-23'

function plant(id: number, nickname: string, overrides: Partial<Plant> = {}): Plant {
  return plantRecord({ id, nickname, days_until_water: null, days_until_feed: null, ...overrides })
}

function summary(rows: DayRow[]) {
  return rows.map(({ label, chips }) => [label, ...chips.map((chip) => chip.plant.nickname)])
}

const late = plant(1, 'Late', { care_due: ['water'], days_until_water: -2, days_until_feed: 2 })
const dueToday = plant(2, 'Due', { care_due: ['water', 'feed'], days_until_water: 0, days_until_feed: 0 })
const held = plant(3, 'Held', { left_to_rain: true, days_until_water: -1 })
const inThree = plant(4, 'Three', { days_until_water: 3 })
const inEight = plant(5, 'Eight', { days_until_water: 8, days_until_feed: 7 })

describe('nextFewDays', () => {
  it('puts each care on its next date, and leaves out what is a week or more away', () => {
    const rows = nextFewDays([late, dueToday, held, inThree, inEight, plant(6, 'Never')], WEDNESDAY)

    expect(summary(rows)).toEqual([
      ['Overdue', 'Late'],
      ['Today', 'Due', 'Held'],
      ['Friday', 'Late'],
      ['Saturday', 'Three'],
    ])
    expect(rows[0].chips[0]).toMatchObject({ care: ['water'], daysLate: 2 })
    expect(rows[2].chips[0]).toMatchObject({ care: ['feed'], daysLate: 0 })
  })

  it('gives a plant one chip for two cares on one day', () => {
    const [today] = nextFewDays([dueToday], WEDNESDAY)
    expect(today.chips).toHaveLength(1)
    expect(today.chips[0].care).toEqual(['water', 'feed'])
  })

  it('never counts a held watering as late, however far past its date', () => {
    const [today] = nextFewDays([{ ...held, days_until_water: -4 }], WEDNESDAY)
    expect(today).toMatchObject({ label: 'Today', chips: [{ care: [], isLeftToRain: true, daysLate: 0 }] })
  })

  it('shows a held plant that is also due a feed once, with both', () => {
    const [today] = nextFewDays([{ ...held, care_due: ['feed'], days_until_feed: 0 }], WEDNESDAY)
    expect(today.chips).toMatchObject([{ care: ['feed'], isLeftToRain: true }])
  })

  it('stops after four later days that have care', () => {
    const daily = [1, 2, 3, 4, 5, 6].map((days) => plant(days, `In ${days}`, { days_until_water: days }))
    expect(nextFewDays(daily, WEDNESDAY).map(({ label }) => label)).toEqual([
      'Tomorrow',
      'Friday',
      'Saturday',
      'Sunday',
    ])
  })

  it('sorts a row by most days late, then by name', () => {
    const overdue = (id: number, name: string, days: number) =>
      plant(id, name, { care_due: ['water'], days_until_water: -days })
    const [row] = nextFewDays([overdue(1, 'Zed', 1), overdue(2, 'Ann', 1), overdue(3, 'Moe', 5)], WEDNESDAY)
    expect(summary([row])).toEqual([['Overdue', 'Moe', 'Ann', 'Zed']])
  })

  it('agrees with the headline about who needs you', () => {
    const plants = [late, dueToday, held, inThree, { ...late, id: 9, care_due: ['water', 'feed'], days_until_feed: 0 }]
    const typed = plants as Plant[]
    const waiting = homeRooms([spaceRecord({ id: 1 })], typed).flatMap((room) => room.waiting.map(({ id }) => id))

    const current = nextFewDays(typed, WEDNESDAY).filter(({ key }) => key === 'overdue' || key === 0)
    const shown = new Set(
      current.flatMap(({ chips }) => chips.filter(({ care }) => care.length > 0).map((chip) => chip.plant.id)),
    )
    expect([...shown].sort()).toEqual(waiting.sort())
  })
})

describe('finishedChips', () => {
  const LOGGED = '2026-12-23T09:00:00Z'
  const watered: Plant = { ...late, care_due: [], days_until_water: 7, last_watered_at: LOGGED }

  it('names a chip whose care was done', () => {
    expect(finishedChips([late], [watered])).toMatchObject([{ row: 'overdue', chip: { plant: { id: 1 } } }])
    expect(
      finishedChips([held], [{ ...held, left_to_rain: false, days_until_water: 7, last_watered_at: LOGGED }]),
    ).toMatchObject([{ row: 0 }])
  })

  it.each([
    ['the plant was deleted', [late], []],
    ['only its schedule changed', [late], [{ ...late, care_due: [], days_until_water: 2 }]],
    [
      'the same watering arrives in another time zone',
      [{ ...dueToday, last_watered_at: '2026-12-16T09:00:00.000-05:00' }],
      [{ ...dueToday, days_until_water: -1, days_until_feed: -1, last_watered_at: '2026-12-16T14:00:00.000Z' }],
    ],
    ['the day turned', [dueToday], [{ ...dueToday, days_until_water: -1, days_until_feed: -1 }]],
    ['the rain hold ended', [held], [{ ...held, left_to_rain: false, care_due: ['water' as const] }]],
    ['care is still due in that row', [dueToday], [{ ...dueToday, care_due: ['feed' as const], days_until_water: 7 }]],
    ['nothing changed', [late], [late]],
  ])('names nothing when %s', (_reason, before, after) => {
    expect(finishedChips(before, after)).toEqual([])
  })
})
