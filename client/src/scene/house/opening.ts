import { Mesh, type Object3D } from 'three'
import { DURATION } from '../../utils/motion'
import { ENTER, EXIT } from '../motion'
import { createSeeThrough } from './seeThrough'

// The arrival: the shut house lifts away and the rooms drop in one after another.
//
//   0        0.25     0.5                        at most 1.5 s
//   |-- lift ---------|
//            |-- first room ---|
//               |-- second room --|  ...  |-- last room --|
//
// The gap between rooms shrinks as the house grows, so it never runs longer.
//
// A shadow on the ground shows through whatever is see-through above it, so the
// ground holds none meanwhile: the shut house's goes before it fades, and the
// rooms' come together as the last one lands.

export const LONGEST_OPENING = 1.5
const FIRST_ROOM_AT = 0.25
const ROOM_GAP = 0.14
// How far a room falls into place, and how far the shut house rises at its own size.
const DROP_METRES = 0.8
const LIFT_METRES = 1.6

// Seconds from the start of the opening.
export type Span = { start: number; length: number }

export function openingTimes(roomCount: number): { lift: Span; rooms: Span[]; total: number } {
  const length = DURATION.expressive
  const mostGap = (LONGEST_OPENING - FIRST_ROOM_AT - length) / Math.max(1, roomCount - 1)
  const gap = Math.min(ROOM_GAP, mostGap)
  const rooms = Array.from({ length: roomCount }, (_, index) => ({ start: FIRST_ROOM_AT + gap * index, length }))
  const lastStart = rooms.at(-1)?.start ?? 0
  return { lift: { start: 0, length }, rooms, total: Math.min(LONGEST_OPENING, lastStart + length) }
}

function progressIn({ start, length }: Span, elapsed: number): number {
  return Math.min(1, Math.max(0, (elapsed - start) / length))
}

// groundShadow: how strong the ground's shadows are, 0 to 1.
// roomShare: how far a room has arrived, 0 to 1, for its lamps to come up with it.
// halfShow: everything part-shown, for the renderer to prepare what fading needs.
export type Opening = {
  total: number
  pose: (elapsed: number) => void
  groundShadow: () => number
  roomShare: (roomIndex: number) => number
  halfShow: () => void
  dispose: () => void
}

export function createOpening(shut: Object3D, rooms: Object3D[]): Opening {
  const times = openingTimes(rooms.length)
  // The shut house is drawn last, so the rooms arriving show through it.
  const shutFade = createSeeThrough(shut, rooms.length + 1)
  const roomFades = rooms.map((room, index) => createSeeThrough(room, index + 1))
  const shares = rooms.map(() => 0)
  const lastRoom = times.rooms.at(-1) ?? times.lift
  const casters: Object3D[] = []
  shut.traverse((child) => {
    if (child instanceof Mesh && child.castShadow) casters.push(child)
  })
  let groundShadow = 1

  function castFromShut(isCasting: boolean) {
    for (const caster of casters) caster.castShadow = isCasting
  }

  function pose(elapsed: number) {
    const lifted = EXIT(progressIn(times.lift, elapsed))
    shut.position.y = LIFT_METRES * lifted
    shutFade.setShown(1 - lifted)
    const isShutCasting = elapsed < FIRST_ROOM_AT
    castFromShut(isShutCasting)
    groundShadow = isShutCasting ? 1 - elapsed / FIRST_ROOM_AT : EXIT(progressIn(lastRoom, elapsed))
    for (const [index, room] of rooms.entries()) {
      const arrived = ENTER(progressIn(times.rooms[index], elapsed))
      const hasLanded = shares[index] === 1 && arrived === 1
      if (hasLanded) continue

      shares[index] = arrived
      room.position.y = DROP_METRES * (1 - arrived)
      roomFades[index].setShown(arrived)
    }
  }

  return {
    total: times.total,
    pose,
    groundShadow: () => groundShadow,
    roomShare: (roomIndex) => shares[roomIndex] ?? 1,
    halfShow: () => {
      for (const fade of [shutFade, ...roomFades]) fade.setShown(0.5)
    },
    dispose: () => {
      shut.position.y = 0
      castFromShut(true)
      for (const room of rooms) room.position.y = 0
      for (const fade of [shutFade, ...roomFades]) fade.dispose()
    },
  }
}
