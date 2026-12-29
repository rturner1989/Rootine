import { describe, expect, it } from 'vitest'
import { createHouseMaterials } from '../../../src/scene/house/materials'
import { furnish } from '../../../src/scene/house/rooms'
import { type RoomKind, SHOWN_PER_ROOM } from '../../../src/utils/house/rooms'

const KINDS: RoomKind[] = ['living', 'bedroom', 'kitchen', 'bathroom', 'office', 'other', 'garden', 'balcony']
// A doorway is cut 2.8m to 3.75m along each wall from its start.
const DOORWAY = { from: 2.6, to: 3.95 }

describe('furnish', () => {
  it.each(KINDS)('gives a %s eight places inside the room, two apart from each other', (kind) => {
    const { materials, dispose } = createHouseMaterials()
    const { places } = furnish(kind, materials)

    expect(places).toHaveLength(8)
    expect(places.length).toBeGreaterThanOrEqual(SHOWN_PER_ROOM)
    for (const [index, place] of places.entries()) {
      expect(place.x).toBeGreaterThan(0)
      expect(place.x).toBeLessThan(4)
      expect(place.z).toBeGreaterThan(0)
      expect(place.z).toBeLessThan(4)
      for (const other of places.slice(index + 1)) {
        const apart = Math.hypot(place.x - other.x, place.z - other.z) + Math.abs(place.y - other.y)
        expect(apart, `${kind} places ${index} too close`).toBeGreaterThan(0.25)
      }
    }
    dispose()
  })

  it.each(
    KINDS.filter((kind) => kind !== 'garden' && kind !== 'balcony'),
  )('keeps a %s’s front-edge places out of the doorways', (kind) => {
    const { materials, dispose } = createHouseMaterials()
    const frontEdge = furnish(kind, materials).places.filter(
      (place) => place.y === 0 && (place.x > 3.3 || place.z > 3.3),
    )

    for (const place of frontEdge) {
      const along = place.x > 3.3 ? place.z : place.x
      expect(along < DOORWAY.from || along > DOORWAY.to, `${kind} place at ${place.x}, ${place.z}`).toBe(true)
    }
    dispose()
  })
})
