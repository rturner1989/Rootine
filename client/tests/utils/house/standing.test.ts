import { describe, expect, it } from 'vitest'
import { houseStanding, isShut } from '../../../src/utils/house/standing'

const usual = { hasFailed: false, roomCount: 3, isOpeningDue: false, isDialogOpen: false }

describe('houseStanding', () => {
  it.each([
    ['failed', { hasFailed: true, roomCount: null }, 'shut-unlit'],
    ['failed for someone who has just arrived', { hasFailed: true, roomCount: null, isOpeningDue: true }, 'shut-unlit'],
    ['still loading', { roomCount: null }, 'loading'],
    ['still loading for someone who has just arrived', { roomCount: null, isOpeningDue: true }, 'shut-lit'],
    ['no rooms', { roomCount: 0 }, 'shut-lit'],
    ['rooms', {}, 'open'],
    ['rooms and a dialog open over them', { isDialogOpen: true }, 'open'],
    ['rooms, with an opening due', { isOpeningDue: true }, 'opening'],
    ['rooms, with an opening due behind a dialog', { isOpeningDue: true, isDialogOpen: true }, 'shut-lit'],
  ])('%s', (_name, situation, standing) => {
    expect(houseStanding({ ...usual, ...situation })).toBe(standing)
  })
})

describe('isShut', () => {
  it('is the closed house, lit or not, and not one that is opening', () => {
    expect((['loading', 'shut-lit', 'shut-unlit', 'opening', 'open'] as const).filter(isShut)).toEqual([
      'shut-lit',
      'shut-unlit',
    ])
  })
})
