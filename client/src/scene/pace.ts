// What is given up on a slow machine: resolution twice, then shadows.
export const DRAWN_SHARES = [1, 0.75, 0.5]

const FRAMES_JUDGED = 30
const FRAMES_TIMED = 5
const SLOW_GAP_MS = 1000 / 50
const SLOW_DRAWING_MS = 1000 / 60

function middleOf(times: number[]): number {
  return [...times].sort((a, b) => a - b)[Math.floor(times.length / 2)]
}

export type PaceOptions = { whenDrawn: () => Promise<void>; onSlow: () => void }

// drew: a frame that began at this time has been drawn; isMoving when the frame
// before asked for it, so the wait between them is the house's own. forget:
// what came before says nothing about what comes next.
export type Pace = { drew: (startedAt: number, isMoving: boolean) => void; forget: () => void }

// Whether the house is drawn too slowly on this machine. Long waits between
// frames are not enough to say so: a browser saving power holds every page at
// 30 a second. So once they are long, a few frames are timed until the graphics
// card has finished them, and only slow drawing counts.
export function createPace({ whenDrawn, onSlow }: PaceOptions): Pace {
  let previous: number | null = null
  let gaps: number[] = []
  let drawings: number[] = []
  let timing = 0
  let isTiming = false

  function forget() {
    previous = null
    gaps = []
    drawings = []
    isTiming = false
    timing += 1
  }

  function time(startedAt: number) {
    const asked = timing
    whenDrawn().then(() => {
      if (asked !== timing) return

      drawings.push(performance.now() - startedAt)
      if (drawings.length < FRAMES_TIMED) return

      const isSlow = middleOf(drawings) > SLOW_DRAWING_MS
      forget()
      if (isSlow) onSlow()
    })
  }

  return {
    drew: (startedAt, isMoving) => {
      const gap = isMoving && previous !== null ? startedAt - previous : null
      previous = startedAt
      if (gap === null) return
      if (isTiming) {
        time(startedAt)
        return
      }

      gaps.push(gap)
      if (gaps.length > FRAMES_JUDGED) gaps.shift()
      isTiming = gaps.length === FRAMES_JUDGED && middleOf(gaps) > SLOW_GAP_MS
    },
    forget,
  }
}

// Settles once the graphics card has finished everything it has been given. A
// fence only reports between tasks, so it is asked again until it has passed. A
// lost drawing has no fence to wait for.
export function waitForDrawing(gl: WebGL2RenderingContext): Promise<void> {
  const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
  if (!fence) return Promise.resolve()

  gl.flush()
  return new Promise((resolve) => {
    function ask(sync: WebGLSync) {
      if (gl.clientWaitSync(sync, 0, 0) === gl.TIMEOUT_EXPIRED) {
        setTimeout(ask, 1, sync)
        return
      }

      gl.deleteSync(sync)
      resolve()
    }
    ask(fence)
  })
}
