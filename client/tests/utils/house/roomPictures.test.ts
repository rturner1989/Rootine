import { describe, expect, it } from 'vitest'
import { ROOM_PICTURE_PX, roomPictureUrl } from '../../../src/utils/house/roomPictures'
import { PICTURE_VERSION } from '../../../src/utils/plant/pictureVersion'

describe('room pictures', () => {
  it('are found by the kind of room, past a copy the browser kept', () => {
    expect(roomPictureUrl('kitchen')).toBe(`/plants/room-kitchen.webp?v=${PICTURE_VERSION}`)
  })

  it('are drawn in the shape the rail gives them', () => {
    expect(ROOM_PICTURE_PX).toEqual({ width: 50, height: 40 })
  })
})
