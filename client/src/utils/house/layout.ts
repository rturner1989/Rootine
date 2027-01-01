// The room level's page: the left block holds the rail and the room, the details
// take the rest. The page and the scene both read these, so the drawing always
// stands beside the details and never under them (room level doc §6.3).
//
//   0      84px  25%                      92.5%   41%, at most 600px
//   | rail |     |-------- the room --------|     | details ...
export const RAIL_PX = 84
const BLOCK_SHARE = 0.41
const BLOCK_MOST_PX = 600
const ROOM_FROM = 0.25
const ROOM_TO = 0.925

export const LEFT_BLOCK_CSS = `round(down, min(${BLOCK_SHARE * 100}%, ${BLOCK_MOST_PX}px), 1px)`

export function leftBlockWidth(columnWidth: number): number {
  return Math.floor(Math.min(columnWidth * BLOCK_SHARE, BLOCK_MOST_PX))
}

// The stepper stands under the room, centred on its strip: below the middle by a
// share of the block's width, which is how far down the room's floor comes, and in
// a short window on the bottom edge.
const STEPPER_BELOW = 0.358
const STEPPER_PX = 40
const BLOCK_CSS = `min(${BLOCK_SHARE * 100}cqw, ${BLOCK_MOST_PX}px)`
export const STEPPER_PLACE_CSS = {
  left: `calc(${BLOCK_CSS} * ${ROOM_FROM})`,
  width: `calc(${BLOCK_CSS} * ${ROOM_TO - ROOM_FROM})`,
  top: `min(50% + ${BLOCK_CSS} * ${STEPPER_BELOW}, 100% - ${STEPPER_PX}px)`,
}

type RoomFrame = { leftClear: number; rightClear: number; topClear: number; bottomClear: number }

// The strips round the room, in pixels from the canvas's edges: the stepper's
// below it, and as much above, so the room stays level with the middle.
export function roomFrame(columnWidth: number): RoomFrame {
  const block = leftBlockWidth(columnWidth)
  return {
    leftClear: block * ROOM_FROM,
    rightClear: columnWidth - block * ROOM_TO,
    topClear: STEPPER_PX,
    bottomClear: STEPPER_PX,
  }
}
