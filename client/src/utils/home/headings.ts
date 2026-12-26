// Where focus goes on Home when the control that held it has gone.
export const PAGE_HEADING_ID = 'home-heading'

export function roomHeadingId(spaceId: number): string {
  return `room-${spaceId}`
}
