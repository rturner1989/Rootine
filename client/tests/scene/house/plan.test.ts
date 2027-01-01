import { Group, type Object3D, Raycaster, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { createHouseMaterials } from '../../../src/scene/house/materials'
import { CELL, gridCells, type PlannedRoom, planHouse, plotCell } from '../../../src/scene/house/plan'
import { furnish } from '../../../src/scene/house/rooms'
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

describe("a room's raised walls", () => {
  const ABOVE_OPENINGS = 2.4
  const { materials } = createHouseMaterials()
  const planned = planHouse(rooms(9, 1), materials).rooms

  // Looks the way the camera does at each back wall, post to post, above its
  // doors and windows, and says where no wall of the room's own stands. 101 steps,
  // so that no look runs along the seam where two pieces meet.
  function gapsIn(room: PlannedRoom, column: number, row: number): string[] {
    const standing = new Group().add(room.parts.clone(), room.walls.clone(), room.raised.clone())
    standing.updateMatrixWorld(true)
    const away = new Vector3(-1, 0, -1).normalize()
    const gaps: string[] = []
    for (let step = 0; step <= 101; step++) {
      const along = (CELL * step) / 101
      const spots = {
        left: new Vector3(column * CELL, ABOVE_OPENINGS, row * CELL + along),
        back: new Vector3(column * CELL + along, ABOVE_OPENINGS, row * CELL),
      }
      for (const [wall, spot] of Object.entries(spots)) {
        const look = new Raycaster(spot.clone().addScaledVector(away, -0.5), away, 0, 0.7)
        if (look.intersectObject(standing, true).length === 0) gaps.push(`${wall} at ${along}`)
      }
    }
    return gaps
  }

  it.each([
    ['the back corner', 0, 0],
    ['a back edge', 1, 0],
    ['a side edge', 0, 1],
    ['the middle', 1, 1],
    ['the front corner', 2, 2],
  ])('close both back walls of the room at %s, posts included, with no other room there', (_where, column, row) => {
    expect(gapsIn(planned[row * 3 + column], column, row)).toEqual([])
  })

  it('are nothing for an outdoor space', () => {
    expect(planned[9].raised.children).toHaveLength(0)
  })

  it('carry the pictures its low walls could not, each hung once', () => {
    const hungIn = (object: Object3D) => {
      let hung = 0
      object.traverse((child) => {
        if (child.userData.hangsOn) hung += 1
      })
      return hung
    }
    const kinds = ['living', 'bedroom', 'kitchen', 'bathroom', 'office'] as const
    const furnished = Array.from({ length: 9 }, (_, index) => houseRoom({ id: index + 1, kind: kinds[index % 5] }))
    const plan = planHouse(furnished, materials).rooms

    expect(plan.map(({ parts, raised }) => hungIn(parts) + hungIn(raised))).toEqual(
      furnished.map(({ kind }) => hungIn(furnish(kind, materials).group)),
    )
    expect(plan.some(({ raised }) => hungIn(raised) > 0)).toBe(true)
  })
})
