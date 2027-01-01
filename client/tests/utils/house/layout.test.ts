import { describe, expect, it } from 'vitest'
import { LEFT_BLOCK_CSS, leftBlockWidth, roomFrame, STEPPER_PLACE_CSS } from '../../../src/utils/house/layout'

// The page column is the window less 24px either side, and 1600px at most
// (room level doc §10): the windows checked are 1024, 1200, 1440, 1920 and 2560.
describe('leftBlockWidth', () => {
  it.each([
    [976, 400],
    [1152, 472],
    [1392, 570],
    [1552, 600],
  ])('gives a column of %ipx a left block of %ipx', (column, block) => {
    expect(leftBlockWidth(column)).toBe(block)
  })

  it('says the same in the stylesheet, so the page and the drawing agree', () => {
    expect(LEFT_BLOCK_CSS).toBe('round(down, min(41%, 600px), 1px)')
  })
})

describe('roomFrame', () => {
  it('keeps the room inside the left block, clear of the details', () => {
    const { leftClear, rightClear } = roomFrame(1552)

    expect(leftClear).toBe(150)
    expect(1552 - rightClear).toBe(555)
  })

  it('keeps the same height clear above and below, as much as the stepper needs', () => {
    const { topClear, bottomClear } = roomFrame(1552)

    expect([topClear, bottomClear]).toEqual([40, 40])
    expect(STEPPER_PLACE_CSS.top).toContain('100% - 40px')
  })
})
