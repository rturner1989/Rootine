import { describe, expect, it } from 'vitest'
import { gridCells, plotCell } from '../../../src/scene/house/plan'
import type { HouseRoom } from '../../../src/utils/house/rooms'
import { houseRoom } from '../../helpers/house'

function rooms(indoor: number, outdoor = 0): HouseRoom[] {
  return [
    ...Array.from({ length: indoor }, (_, index) => houseRoom({ id: index + 1 })),
    ...Array.from({ length: outdoor }, (_, index) => houseRoom({ id: 100 + index, kind: 'garden', outdoor: true })),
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

describe('plotCell', () => {
  it("takes the grid's free cell when there is one", () => {
    expect(plotCell(rooms(3))).toEqual({ column: 1, row: 1 })
    expect(plotCell(rooms(5))).toEqual({ column: 2, row: 1 })
  })

  it('stands beside the back row when the grid is full', () => {
    expect(plotCell(rooms(1))).toEqual({ column: 1, row: 0 })
    expect(plotCell(rooms(4))).toEqual({ column: 2, row: 0 })
    expect(plotCell(rooms(9, 2))).toEqual({ column: 3, row: 0 })
  })

  it('stands where the house would be, behind the outdoor rows, with no indoor room', () => {
    expect(plotCell(rooms(0, 2))).toEqual({ column: 0, row: -1 })
  })

  it('never lands on a room', () => {
    for (let indoor = 1; indoor <= 12; indoor++) {
      const taken = gridCells(rooms(indoor, 2)).map(({ column, row }) => `${column},${row}`)
      const { column, row } = plotCell(rooms(indoor, 2))
      expect(taken).not.toContain(`${column},${row}`)
    }
  })
})
