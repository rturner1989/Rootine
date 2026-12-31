import { afterEach, describe, expect, it, vi } from 'vitest'
import { createPace, waitForDrawing } from '../../src/scene/pace'

type Machine = { gap: number; drawing: number; frames?: number; isMoving?: boolean }

// Plays frames that arrive every `gap` ms and take the graphics card `drawing` ms.
function setUp() {
  let now = 0
  let lastDrawing = 0
  vi.spyOn(performance, 'now').mockImplementation(() => now + lastDrawing)
  const onSlow = vi.fn()
  const pace = createPace({ whenDrawn: () => Promise.resolve(), onSlow })

  async function play({ gap, drawing, frames = 40, isMoving = true }: Machine) {
    for (let frame = 0; frame < frames; frame++) {
      now += gap
      lastDrawing = drawing
      pace.drew(now, isMoving)
      await Promise.resolve()
    }
  }
  return { pace, onSlow, play }
}

afterEach(() => vi.restoreAllMocks())

describe('createPace', () => {
  it('says so once when both the frames and the drawing are slow', async () => {
    const { onSlow, play } = setUp()
    await play({ gap: 40, drawing: 35 })

    expect(onSlow).toHaveBeenCalledOnce()
  })

  it('leaves a browser that holds pages at 30 frames a second alone', async () => {
    const { onSlow, play } = setUp()
    await play({ gap: 33, drawing: 8, frames: 200 })

    expect(onSlow).not.toHaveBeenCalled()
  })

  it('never times a house that keeps up, however long a single frame takes', async () => {
    const { onSlow, play } = setUp()
    for (let stretch = 0; stretch < 4; stretch++) {
      await play({ gap: 8, drawing: 5, frames: 20 })
      await play({ gap: 90, drawing: 80, frames: 1 })
    }

    expect(onSlow).not.toHaveBeenCalled()
  })

  it('judges the drawing by its middle time, not by one stutter', async () => {
    const { onSlow, play } = setUp()
    await play({ gap: 33, drawing: 8, frames: 32 })
    await play({ gap: 33, drawing: 60, frames: 1 })
    await play({ gap: 33, drawing: 8, frames: 6 })

    expect(onSlow).not.toHaveBeenCalled()
  })

  it('does not count the wait before a still house moves again', async () => {
    const { onSlow, play } = setUp()
    await play({ gap: 900, drawing: 35, frames: 80, isMoving: false })

    expect(onSlow).not.toHaveBeenCalled()
  })

  it('starts over when told to forget, a drawing still being timed included', async () => {
    const { pace, onSlow, play } = setUp()
    await play({ gap: 40, drawing: 35, frames: 34 })
    pace.forget()
    await play({ gap: 40, drawing: 35, frames: 30 })
    expect(onSlow).not.toHaveBeenCalled()

    await play({ gap: 40, drawing: 35, frames: 10 })
    expect(onSlow).toHaveBeenCalledOnce()
  })
})

describe('waitForDrawing', () => {
  function standInContext(answers: number[]) {
    return {
      SYNC_GPU_COMMANDS_COMPLETE: 1,
      TIMEOUT_EXPIRED: 2,
      CONDITION_SATISFIED: 3,
      fenceSync: vi.fn((): object | null => ({})),
      flush: vi.fn(),
      clientWaitSync: vi.fn(() => answers.shift()),
      deleteSync: vi.fn(),
    }
  }

  it('asks until the graphics card has finished, then lets the fence go', async () => {
    const gl = standInContext([2, 2, 3])
    await waitForDrawing(gl as unknown as WebGL2RenderingContext)

    expect(gl.clientWaitSync).toHaveBeenCalledTimes(3)
    expect(gl.deleteSync).toHaveBeenCalledOnce()
  })

  it('waits for nothing once the drawing is lost', async () => {
    const gl = standInContext([])
    gl.fenceSync.mockReturnValue(null)
    await waitForDrawing(gl as unknown as WebGL2RenderingContext)

    expect(gl.clientWaitSync).not.toHaveBeenCalled()
  })
})
