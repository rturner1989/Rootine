import type { WebGLRenderer } from 'three'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createStage, type StageOptions } from '../../src/scene/stage'
import type { HouseRoom } from '../../src/utils/house/rooms'
import { housePlant, houseRoom } from '../helpers/house'

const ROOMS: HouseRoom[] = [houseRoom({ id: 1, kind: 'living', plants: [housePlant(1)] })]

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
    getDrawingBufferSize: vi.fn((target: { set: (x: number, y: number) => unknown }) => target.set(800, 600)),
    setRenderTarget: vi.fn(),
    clear: vi.fn(),
    getClearAlpha: vi.fn(() => 0),
    autoClear: true,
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
    onPoint: vi.fn(),
    onChoosePlant: vi.fn(),
    onView: vi.fn(),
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
    stage.setReducedMotion(true)
    stage.show(ROOMS)
    resizeTo(800, 600)
    flushFrames()

    const thirsty = structuredClone(ROOMS)
    thirsty[0].plants[0].look.healthState = 'thirsty'
    stage.show(thirsty)
    flushFrames()
    expect(renderer.render).toHaveBeenCalledTimes(2)

    stage.show([...thirsty, houseRoom({ id: 2, kind: 'kitchen' })])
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

    stage.show([...ROOMS, houseRoom({ id: 2, kind: 'kitchen' })])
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
    for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointerleave', 'pointerenter']) {
      expect(canvasRemoved).toHaveBeenCalledWith(type, expect.any(Function))
    }

    const again = createStage(canvas, {
      onFirstFrame: vi.fn(),
      onLost: vi.fn(),
      onPoint: vi.fn(),
      onChoosePlant: vi.fn(),
      onView: vi.fn(),
      createRenderer: () => standInRenderer() as unknown as WebGLRenderer,
    })
    again.show(ROOMS)
    resizeTo(800, 600)
    flushFrames()
    again.destroy()
  })

  it('draws while a room lights and the rest dim, then stops, and costs nothing still', () => {
    let now = 1000
    vi.spyOn(performance, 'now').mockImplementation(() => now)
    const { renderer, stage } = makeStage()
    stage.show(ROOMS)
    resizeTo(800, 600)
    flushFrames()
    const still = renderer.render.mock.calls.length

    stage.light(1)
    now += 100
    flushFrames()
    expect(pendingFrames.size).toBe(1)
    now += 1000
    flushFrames()
    flushFrames()
    expect(pendingFrames.size).toBe(0)
    expect(renderer.render.mock.calls.length).toBeGreaterThan(still)

    const lit = renderer.render.mock.calls.length
    stage.light(1)
    flushFrames()
    expect(renderer.render.mock.calls.length).toBe(lit)
    stage.destroy()
  })

  it('steps the turn and tilt, reports a limit, and resets both', () => {
    const { stage, options } = makeStage()
    stage.setReducedMotion(true)
    stage.show(ROOMS)
    resizeTo(800, 600)

    stage.turnBy(1)
    stage.turnBy(1)
    stage.turnBy(1)
    expect(options.onView).toHaveBeenLastCalledWith(expect.objectContaining({ turned: true, atRight: true }))
    stage.tiltBy(-1)
    stage.tiltBy(-1)
    expect(options.onView).toHaveBeenLastCalledWith(expect.objectContaining({ atAbove: true }))

    stage.resetView()
    expect(options.onView).toHaveBeenLastCalledWith({
      turned: false,
      atLeft: false,
      atRight: false,
      atAbove: false,
      atLevel: false,
    })
    stage.destroy()
  })

  it('reports the room under the pointer once, and nothing for a move that changes nothing', () => {
    const { canvas, stage, options } = makeStage()
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 800, 600))
    stage.show(ROOMS)
    resizeTo(800, 600)
    flushFrames()

    canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: 5, clientY: 5 }))
    expect(options.onPoint).not.toHaveBeenCalled()
    canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: 400, clientY: 300 }))
    canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: 401, clientY: 300 }))
    expect(options.onPoint).toHaveBeenCalledTimes(1)
    expect(options.onPoint).toHaveBeenCalledWith(expect.objectContaining({ roomId: 1 }))
    expect(canvas.style.cursor).toBe('pointer')
    stage.destroy()
  })

  it('redraws shadows after a drag, which moves the turn without a tween', () => {
    const { canvas, renderer, stage } = makeStage()
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 800, 600))
    stage.show(ROOMS)
    resizeTo(800, 600)
    flushFrames()
    renderer.shadowMap.needsUpdate = false

    canvas.dispatchEvent(new PointerEvent('pointerdown', { clientX: 400, clientY: 300, button: 0, buttons: 1 }))
    canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: 460, clientY: 300, buttons: 1 }))
    flushFrames()
    expect(renderer.shadowMap.needsUpdate).toBe(true)
    stage.destroy()
  })

  it('drags only with the main button, and lets go of a press whose button was released elsewhere', () => {
    const { canvas, stage, options } = makeStage()
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 800, 600))
    stage.show(ROOMS)
    resizeTo(800, 600)

    canvas.dispatchEvent(new PointerEvent('pointerdown', { clientX: 400, clientY: 300, button: 2, buttons: 2 }))
    canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: 500, clientY: 300, buttons: 2 }))
    expect(options.onView).not.toHaveBeenCalled()

    canvas.dispatchEvent(new PointerEvent('pointerdown', { clientX: 400, clientY: 300, button: 0, buttons: 1 }))
    canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: 500, clientY: 300, buttons: 0 }))
    expect(options.onView).not.toHaveBeenCalled()
    stage.destroy()
  })

  it('asks the pointer again after the light came from elsewhere, so the last mover wins', () => {
    const { canvas, stage, options } = makeStage()
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 800, 600))
    stage.show(ROOMS)
    resizeTo(800, 600)
    flushFrames()

    canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: 400, clientY: 300 }))
    expect(options.onPoint).toHaveBeenCalledTimes(1)
    stage.light(99)
    canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: 401, clientY: 300 }))
    expect(options.onPoint).toHaveBeenCalledTimes(2)
    stage.destroy()
  })

  it('redraws shadows when plants change under reduced motion, where nothing tweens', () => {
    const { renderer, stage } = makeStage()
    stage.setReducedMotion(true)
    stage.show(ROOMS)
    resizeTo(800, 600)
    flushFrames()
    renderer.shadowMap.needsUpdate = false

    const thirsty = structuredClone(ROOMS)
    thirsty[0].plants[0].look.healthState = 'thirsty'
    stage.show(thirsty)
    expect(renderer.shadowMap.needsUpdate).toBe(true)
    stage.destroy()
  })
})
