import { describe, expect, it } from 'vitest'
import { COLOURS } from '../../src/scene/colours'
import { createSunnyLight, SUN_DIRECTION } from '../../src/scene/light'

describe('createSunnyLight', () => {
  it("is the house's sunny sky: sky 2.1, sun 1.45, from over the viewer's shoulder", () => {
    const { sky, sun } = createSunnyLight()

    expect(sky.intensity).toBe(2.1)
    expect(sun.intensity).toBe(1.45)
    expect(`#${sky.groundColor.getHexString()}`).toBe(COLOURS.lightGround)
    expect(sun.position.toArray()).toEqual([...SUN_DIRECTION])
  })
})
