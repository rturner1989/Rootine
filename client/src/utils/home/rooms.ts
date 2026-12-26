import type { Plant } from '../../types/plant'
import type { Space } from '../../types/space'
import { byCareNeeded } from '../care/order'

export type HomeRoom = { space: Space; plants: Plant[]; waiting: Plant[] }

// Empty rooms last. Ties keep the server's order.
function byNeedThenEmptyLast(first: HomeRoom, second: HomeRoom): number {
  const moreWaiting = second.waiting.length - first.waiting.length
  return moreWaiting || Number(first.plants.length === 0) - Number(second.plants.length === 0)
}

// Every room with its plants, the ones that need you first. The headline, the
// room summaries, the tiles' edges and their buttons all read this, so what
// needs you is asked once: is there anything in the server's care_due?
export function homeRooms(spaces: Space[], plants: Plant[]): HomeRoom[] {
  const rooms = spaces.map((space) => {
    const inRoom = plants.filter((plant) => plant.space_id === space.id).sort(byCareNeeded)
    return { space, plants: inRoom, waiting: inRoom.filter((plant) => plant.care_due.length > 0) }
  })
  return rooms.sort(byNeedThenEmptyLast)
}
