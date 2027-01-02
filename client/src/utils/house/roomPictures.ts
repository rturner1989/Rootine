import { PICTURE_VERSION } from '../plant/pictureVersion'
import type { RoomKind } from './rooms'

// Each kind of room as a picture, for the rail. Rendered with the plants' (npm run
// pictures), and shaped as the rail draws it.
export const ROOM_PICTURE_PX = { width: 50, height: 40 }

export function roomPictureName(kind: RoomKind): string {
  return `room-${kind}`
}

export function roomPictureUrl(kind: RoomKind): string {
  return `/plants/${roomPictureName(kind)}.webp?v=${PICTURE_VERSION}`
}
