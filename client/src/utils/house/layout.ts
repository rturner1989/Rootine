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

// The strips either side of the room, in pixels from the page column's edges.
export function roomFrame(columnWidth: number): { leftClear: number; rightClear: number } {
  const block = leftBlockWidth(columnWidth)
  return { leftClear: block * ROOM_FROM, rightClear: columnWidth - block * ROOM_TO }
}
