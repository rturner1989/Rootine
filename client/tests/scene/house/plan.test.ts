import { describe, expect, it } from 'vitest'
import { gridCells } from '../../../src/scene/house/plan'
import type { HouseRoom } from '../../../src/utils/house'

function rooms(indoor: number, outdoor = 0): HouseRoom[] {
  return [
    ...Array.from({ length: indoor }, (_, index) => ({
      id: index + 1,
      kind: 'other' as const,
      outdoor: false,
      plants: [],
    })),
    ...Array.from({ length: outdoor }, (_, index) => ({
      id: 100 + index,
      kind: 'garden' as const,
      outdoor: true,
      plants: [],
    })),
  ]
}

function columnsOf(indoor: number): number {
  return Math.max(...gridCells(rooms(indoor)).map((cell) => cell.column)) + 1
}

describe('gridCells', () => {
  it('lays four rooms in a 2 by 2 grid, filled from the back', () => {
    expect(gridCells(rooms(4)).map(({ column, row }) => [column, row])).toEqual([
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ])
  })

  it('adds a column with the 5th, 10th and 17th room', () => {
    expect([4, 5, 9, 10, 16, 17].map(columnsOf)).toEqual([2, 3, 3, 4, 4, 5])
  })

  it('puts outdoor spaces in a row at the front, at least two across', () => {
    const cells = gridCells(rooms(1, 2))

    expect(cells.filter((cell) => cell.room.outdoor).map(({ column, row }) => [column, row])).toEqual([
      [0, 1],
      [1, 1],
    ])
  })

  it('draws outdoor spaces with no indoor room at all', () => {
    expect(gridCells(rooms(0, 2)).map(({ column, row }) => [column, row])).toEqual([
      [0, 0],
      [1, 0],
    ])
  })
})
