import type { WebGLRenderer } from 'three'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createStage, type StageOptions } from '../../src/scene/stage'
import type { HouseRoom } from '../../src/utils/house'

const ROOMS: HouseRoom[] = [
  {
    id: 1,
    kind: 'living',
    outdoor: false,
    plants: [{ id: 1, look: { shape: 'fern', healthState: 'thriving', personality: 'chill' } }],
  },
]

// Frames run only when a test flushes them, so "draws nothing more" is checkable.
let pendingFrames = new Map<number, FrameRequestCallback>()
let nextFrame = 1
function flushFrames() {
  const due = pendingFrames
  pendingFrames = new Map()
  for (const callback of due.values()) callback(performance.now())
}

let resizeCallbacks: ResizeObserverCallback[] = []
const disconnect = vi.fn()
function resizeTo(width: number, height: number) {
  for (const callback of resizeCallbacks) {
    callback([{ contentRect: { width, height } } as ResizeObserverEntry], {} as ResizeObserver)
  }
}

let isHidden = false

function standInRenderer() {
  return {
    setPixelRatio: vi.fn(),
    getPixelRatio: vi.fn(() => 1),
    setClearColor: vi.fn(),
    setSize: vi.fn(),
    render: vi.fn(),
    dispose: vi.fn(),
    toneMapping: 0,
    shadowMap: { enabled: false, type: 0, autoUpdate: true, needsUpdate: false },
    info: { render: { calls: 0 } },
  }
}

function makeStage(overrides: Partial<StageOptions> = {}) {
  const canvas = document.createElement('canvas')
  const renderer = standInRenderer()
  const options = {
    onFirstFrame: vi.fn(),
    onLost: vi.fn(),
    createRenderer: () => renderer as unknown as WebGLRenderer,
    ...overrides,
  }
  const stage = createStage(canvas, options)
  return { canvas, renderer, stage, options }
}

beforeEach(() => {
  pendingFrames = new Map()
  resizeCallbacks = []
  isHidden = false
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    nextFrame += 1
    pendingFrames.set(nextFrame, callback)
    return nextFrame
  })
  vi.stubGlobal('cancelAnimationFrame', (id: number) => pendingFrames.delete(id))
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: ResizeObserverCallback) {
        resizeCallbacks.push(callback)
      }
      observe() {}
      disconnect = disconnect
    },
  )
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => isHidden })
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('createStage', () => {
  it('draws once, reports its first frame, then draws nothing more while still', () => {
    const { renderer, stage, options } = makeStage()
    stage.show(ROOMS)
    resizeTo(800, 600)
    flushFrames()

    expect(renderer.render).toHaveBeenCalledTimes(1)
    expect(options.onFirstFrame).toHaveBeenCalledTimes(1)
    flushFrames()
    flushFrames()
    expect(renderer.render).toHaveBeenCalledTimes(1)
    expect(pendingFrames.size).toBe(0)
    stage.destroy()
  })

  it('draws nothing while the canvas has no size', () => {
    const { renderer, stage } = makeStage()
    stage.show(ROOMS)
    resizeTo(0, 0)
    flushFrames()

    expect(renderer.render).not.toHaveBeenCalled()
    stage.destroy()
  })

  it('draws nothing while the page is hidden, and once when it shows again', () => {
    const { renderer, stage } = makeStage()
    isHidden = true
    stage.show(ROOMS)
    resizeTo(800, 600)
    flushFrames()
    expect(renderer.render).not.toHaveBeenCalled()

    isHidden = false
    document.dispatchEvent(new Event('visibilitychange'))
    flushFrames()
    expect(renderer.render).toHaveBeenCalledTimes(1)
    stage.destroy()
  })

  it('draws again straight after a resize, so the cleared canvas is never shown', () => {
    const { renderer, stage } = makeStage()
    stage.show(ROOMS)
    resizeTo(800, 600)
    flushFrames()
    resizeTo(1000, 600)

    expect(renderer.setSize).toHaveBeenLastCalledWith(1000, 600, false)
    expect(renderer.render).toHaveBeenCalledTimes(2)
    flushFrames()
    expect(renderer.render).toHaveBeenCalledTimes(2)
    stage.destroy()
  })

  it('redraws for a new posture, and fades to a new plan', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const { canvas, renderer, stage } = makeStage()
    stage.show(ROOMS)
    resizeTo(800, 600)
    flushFrames()

    const thirsty = structuredClone(ROOMS)
    thirsty[0].plants[0].look.healthState = 'thirsty'
    stage.show(thirsty)
    flushFrames()
    expect(renderer.render).toHaveBeenCalledTimes(2)

    stage.show([...thirsty, { id: 2, kind: 'kitchen', outdoor: false, plants: [] }])
    expect(canvas.style.opacity).toBe('0')
    vi.runAllTimers()
    flushFrames()
    expect(canvas.style.opacity).toBe('1')
    expect(renderer.render).toHaveBeenCalledTimes(3)
    stage.destroy()
  })

  it('ends on the newest rooms when a change is undone during the fade', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const { canvas, stage } = makeStage()
    stage.show(ROOMS)
    resizeTo(800, 600)

    stage.show([...ROOMS, { id: 2, kind: 'kitchen', outdoor: false, plants: [] }])
    stage.show(ROOMS)
    vi.runAllTimers()
    expect(canvas.style.opacity).toBe('1')

    stage.show(ROOMS)
    expect(canvas.style.opacity).toBe('1')
    expect(vi.getTimerCount()).toBe(0)
    stage.destroy()
  })

  it('sizes the canvas once per resize, and reads the pixel ratio again when the screen changes', () => {
    const listeners = new Map<string, () => void>()
    const query = {
      addEventListener: vi.fn((_type: string, listener: () => void) => listeners.set('change', listener)),
      removeEventListener: vi.fn(),
    }
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => query),
    )
    vi.stubGlobal('devicePixelRatio', 1)
    const { renderer, stage } = makeStage()
    stage.show(ROOMS)
    resizeTo(800, 600)
    expect(renderer.setPixelRatio).not.toHaveBeenCalled()

    vi.stubGlobal('devicePixelRatio', 2)
    listeners.get('change')?.()
    expect(renderer.setPixelRatio).toHaveBeenCalledWith(2)
    expect(window.matchMedia).toHaveBeenLastCalledWith('(resolution: 2dppx)')

    stage.destroy()
    expect(query.removeEventListener).toHaveBeenCalledWith('change', expect.any(Function))
  })

  it('reports a lost drawing once', () => {
    const { canvas, stage, options } = makeStage()
    canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }))
    canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }))

    expect(options.onLost).toHaveBeenCalledTimes(1)
    stage.destroy()
  })

  it('leaves nothing behind when destroyed, and can be made again on the same canvas', () => {
    const added = vi.spyOn(document, 'addEventListener')
    const removed = vi.spyOn(document, 'removeEventListener')
    const { canvas, renderer, stage } = makeStage()
    const canvasRemoved = vi.spyOn(canvas, 'removeEventListener')
    stage.show(ROOMS)
    resizeTo(800, 600)

    stage.destroy()
    expect(pendingFrames.size).toBe(0)
    expect(disconnect).toHaveBeenCalled()
    expect(renderer.dispose).toHaveBeenCalled()
    expect(removed.mock.calls.map(([type]) => type)).toEqual(added.mock.calls.map(([type]) => type))
    expect(canvasRemoved).toHaveBeenCalledWith('webglcontextlost', expect.any(Function))

    const again = createStage(canvas, {
      onFirstFrame: vi.fn(),
      onLost: vi.fn(),
      createRenderer: () => standInRenderer() as unknown as WebGLRenderer,
    })
    again.show(ROOMS)
    resizeTo(800, 600)
    flushFrames()
    again.destroy()
  })
})
