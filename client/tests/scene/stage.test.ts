import {
  Box3,
  type Material,
  Mesh,
  type Object3D,
  PointLight,
  type WebGLProgramParametersWithUniforms,
  type WebGLRenderer,
} from 'three'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CELL, RAISED_TRAVEL } from '../../src/scene/house/plan'
import { SHOWN_LAYER } from '../../src/scene/layers'
import { createStage, type StageOptions } from '../../src/scene/stage'
import { leftBlockWidth } from '../../src/utils/house/layout'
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
    compileAsync: vi.fn(() => Promise.resolve()),
  }
}

function makeStage(overrides: Partial<StageOptions> = {}) {
  const canvas = document.createElement('canvas')
  const renderer = standInRenderer()
  const options = {
    onDrawn: vi.fn(),
    onOpened: vi.fn(),
    onLost: vi.fn(),
    onPoint: vi.fn(),
    onChoosePlant: vi.fn(),
    onChoosePlot: vi.fn(),
    onChooseBack: vi.fn(),
    onChooseRoom: vi.fn(),
    onRoomArrived: vi.fn(),
    onHouseWhole: vi.fn(),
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

// The glow draws scenes of its own after the house, so tests look back to the
// last drawing of the house's scene: the one with more than a single child.
function houseSceneOf(renderer: ReturnType<typeof standInRenderer>): Object3D {
  const calls = [...renderer.render.mock.calls].reverse() as [Object3D][]
  return calls.find(([scene]) => scene.children.length > 1)?.[0] as Object3D
}

// The scene's greying values, read through a material the stage taught to grey.
function houseDimOf(renderer: ReturnType<typeof standInRenderer>, uniform = 'houseDim'): number {
  let dim = Number.NaN
  houseSceneOf(renderer).traverse((child) => {
    const material = [(child as Object3D & { material?: Material | Material[] }).material ?? []].flat()[0]
    if (!material?.userData.greys || !Number.isNaN(dim)) return

    const shader = {
      uniforms: {},
      vertexShader: '',
      fragmentShader: '',
    } as unknown as WebGLProgramParametersWithUniforms
    material.onBeforeCompile(shader, undefined as never)
    dim = (shader.uniforms[uniform] as { value: number }).value
  })
  return dim
}

function lampsInHouse(renderer: ReturnType<typeof standInRenderer>): number {
  let count = 0
  houseSceneOf(renderer).traverse((child) => {
    if (child instanceof PointLight) count += 1
  })
  return count
}

function lampsOn(renderer: ReturnType<typeof standInRenderer>): number {
  let count = 0
  houseSceneOf(renderer).traverse((child) => {
    if (child instanceof PointLight && child.intensity > 0) count += 1
  })
  return count
}

// Where the pointer sees a room, on a grid over an 800 by 600 canvas.
function spotsOverARoom(moveView: (stage: ReturnType<typeof makeStage>['stage']) => void): Set<string> {
  const { canvas, stage } = makeStage()
  vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 800, 600))
  stage.setReducedMotion(true)
  stage.show(ROOMS)
  resizeTo(800, 600)
  moveView(stage)
  flushFrames()
  const spots = new Set<string>()
  for (let x = 0; x <= 800; x += 20) {
    for (let y = 0; y <= 600; y += 20) {
      canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: y }))
      if (canvas.style.cursor === 'pointer') spots.add(`${x},${y}`)
    }
  }
  stage.destroy()
  return spots
}

// A spot off the house from where it starts that a room covers once the view moves.
function spotARoomMovesUnder(moveView: (stage: ReturnType<typeof makeStage>['stage']) => void): [number, number] {
  const atHome = spotsOverARoom(() => {})
  const spot = [...spotsOverARoom(moveView)].find((place) => !atHome.has(place))
  expect(spot).toBeDefined()
  const [x, y] = (spot ?? '').split(',').map(Number)
  return [x, y]
}

describe('createStage', () => {
  it('draws once, reports the house, then draws nothing more while still', () => {
    const { renderer, stage, options } = makeStage()
    stage.show(ROOMS)
    resizeTo(800, 600)
    flushFrames()

    expect(renderer.render).toHaveBeenCalledTimes(1)
    expect(vi.mocked(options.onDrawn).mock.calls).toEqual([['house']])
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

  describe('on a slow machine', () => {
    // Turns the house back and forth, each frame `gap` ms after the last and
    // `drawing` ms on the graphics card.
    function setUpMachine({ gap, drawing }: { gap: number; drawing: number }) {
      let now = 1000
      vi.spyOn(performance, 'now').mockImplementation(() => now)
      const made = makeStage({
        whenDrawn: async () => {
          now += drawing
        },
      })
      made.renderer.setPixelRatio.mockImplementation((ratio: number) =>
        made.renderer.getPixelRatio.mockReturnValue(ratio),
      )
      made.stage.show(ROOMS)
      resizeTo(800, 600)
      flushFrames()

      let direction: 1 | -1 = 1
      async function turn(frames: number) {
        for (let frame = 0; frame < frames; frame++) {
          if (pendingFrames.size === 0) {
            made.stage.turnBy(direction)
            direction = direction === 1 ? -1 : 1
          }
          now += gap
          flushFrames()
          await Promise.resolve()
          await Promise.resolve()
        }
      }
      return { ...made, turn }
    }
    afterEach(() => vi.restoreAllMocks())

    const shares = (renderer: ReturnType<typeof standInRenderer>) =>
      renderer.setPixelRatio.mock.calls.map(([ratio]) => ratio)
    const castsShadows = (renderer: ReturnType<typeof standInRenderer>) =>
      houseSceneOf(renderer).children.some((child) => 'isDirectionalLight' in child && child.castShadow)

    it('gives up sharpness twice, then shadows, then nothing more', async () => {
      const { renderer, stage, turn } = setUpMachine({ gap: 40, drawing: 30 })
      expect(castsShadows(renderer)).toBe(true)

      await turn(900)
      expect(shares(renderer)).toEqual([0.75, 0.5])
      expect(castsShadows(renderer)).toBe(false)
      stage.destroy()
    })

    it('keeps the full drawing where the browser only holds its frames back', async () => {
      const { renderer, stage, turn } = setUpMachine({ gap: 33, drawing: 5 })

      await turn(300)
      expect(shares(renderer)).toEqual([])
      expect(castsShadows(renderer)).toBe(true)
      stage.destroy()
    })

    it('keeps what it gave up through a resize', async () => {
      const { renderer, stage, turn } = setUpMachine({ gap: 40, drawing: 30 })
      await turn(50)
      expect(shares(renderer)).toEqual([0.75])

      resizeTo(1000, 700)
      expect(shares(renderer)).toEqual([0.75])
      stage.destroy()
    })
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
    flushFrames()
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
      onDrawn: vi.fn(),
      onOpened: vi.fn(),
      onLost: vi.fn(),
      onPoint: vi.fn(),
      onChoosePlant: vi.fn(),
      onChoosePlot: vi.fn(),
      onChooseBack: vi.fn(),
      onChooseRoom: vi.fn(),
      onRoomArrived: vi.fn(),
      onHouseWhole: vi.fn(),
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

  it('washes the house light behind a plant over the expressive time, then stops, and brings it back', () => {
    let now = 1000
    vi.spyOn(performance, 'now').mockImplementation(() => now)
    const { renderer, stage } = makeStage()
    stage.show(ROOMS)
    resizeTo(800, 600)
    flushFrames()
    expect(lampsOn(renderer)).toBe(lampsInHouse(renderer))

    stage.focus({ kind: 'plant', plantId: 1 })
    now += 100
    flushFrames()
    expect(pendingFrames.size).toBe(1)
    now += 1000
    flushFrames()
    flushFrames()
    expect(pendingFrames.size).toBe(0)
    expect(houseDimOf(renderer, 'houseWash')).toBe(1)
    expect(lampsOn(renderer)).toBe(lampsInHouse(renderer))

    const behind = renderer.render.mock.calls.length
    stage.focus({ kind: 'plant', plantId: 1 })
    flushFrames()
    expect(renderer.render.mock.calls.length).toBe(behind)

    stage.focus({ kind: 'house' })
    now += 1100
    flushFrames()
    flushFrames()
    expect(pendingFrames.size).toBe(0)
    expect(houseDimOf(renderer, 'houseWash')).toBe(0)
    expect(lampsOn(renderer)).toBe(lampsInHouse(renderer))
    stage.destroy()
  })

  it('eases a plant home on closing, and says so once it is there', () => {
    let now = 1000
    vi.spyOn(performance, 'now').mockImplementation(() => now)
    const { stage, options } = makeStage()
    stage.show(ROOMS)
    resizeTo(800, 600)
    stage.focus({ kind: 'plant', plantId: 1 })
    now += 1100
    flushFrames()
    flushFrames()

    stage.focus({ kind: 'house' })
    now += 250
    flushFrames()
    expect(options.onHouseWhole).not.toHaveBeenCalled()
    now += 1000
    flushFrames()
    flushFrames()
    expect(options.onHouseWhole).toHaveBeenCalledOnce()
    stage.destroy()
  })

  it('puts the house back at full size at once under reduced motion', () => {
    const { renderer, stage } = makeStage()
    stage.setReducedMotion(true)
    stage.show(ROOMS)
    resizeTo(800, 600)
    stage.focus({ kind: 'plant', plantId: 1 })
    flushFrames()
    expect(houseSceneOf(renderer).children.some((child) => child.scale.x < 1)).toBe(true)

    stage.focus({ kind: 'house' })
    flushFrames()
    expect(houseSceneOf(renderer).children.every((child) => child.scale.x === 1)).toBe(true)
    expect(houseDimOf(renderer, 'houseWash')).toBe(0)
    stage.destroy()
  })

  it('neither picks under a still pointer nor goes back on a drag while a plant stands in front', () => {
    const { canvas, stage, options } = makeStage()
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 800, 600))
    stage.show(ROOMS)
    resizeTo(800, 600)
    canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: 400, clientY: 300 }))
    vi.mocked(options.onPoint).mockClear()

    // Bringing a plant forward reports the pointer over nothing, once.
    stage.focus({ kind: 'plant', plantId: 1 })
    expect(options.onPoint).toHaveBeenCalledWith({ roomId: null, plantId: null })
    vi.mocked(options.onPoint).mockClear()
    flushFrames()
    flushFrames()
    expect(options.onPoint).not.toHaveBeenCalled()

    canvas.dispatchEvent(new PointerEvent('pointerdown', { clientX: 400, clientY: 300, button: 0, buttons: 1 }))
    canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: 480, clientY: 300, buttons: 1 }))
    canvas.dispatchEvent(new PointerEvent('pointerup', { clientX: 480, clientY: 300, button: 0 }))
    expect(options.onChooseBack).not.toHaveBeenCalled()
    expect(options.onPoint).not.toHaveBeenCalled()
    stage.destroy()
  })

  it('takes a click as going back while a plant stands in front, and picks nothing', () => {
    const { canvas, stage, options } = makeStage()
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 800, 600))
    stage.show(ROOMS)
    resizeTo(800, 600)
    stage.focus({ kind: 'plant', plantId: 1 })

    canvas.dispatchEvent(new PointerEvent('pointerdown', { clientX: 400, clientY: 300, button: 0, buttons: 1 }))
    canvas.dispatchEvent(new PointerEvent('pointerup', { clientX: 400, clientY: 300, button: 0 }))
    canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: 420, clientY: 310 }))

    expect(options.onChooseBack).toHaveBeenCalledOnce()
    expect(options.onChoosePlant).not.toHaveBeenCalled()
    expect(options.onPoint).not.toHaveBeenCalled()
    stage.destroy()
  })

  it('paints callouts from the highest on screen down, and again once the house has turned', () => {
    const { stage } = makeStage()
    const plants = new Map([1, 2, 3, 4].map((id) => [id, document.createElement('div')]))
    stage.setReducedMotion(true)
    stage.show([
      houseRoom({ id: 1, kind: 'living', plants: [housePlant(1), housePlant(2)] }),
      houseRoom({ id: 2, kind: 'kitchen', plants: [housePlant(3), housePlant(4)] }),
    ])
    stage.placeLabels({ rooms: new Map(), plants, tags: new Map() })
    resizeTo(800, 600)
    flushFrames()

    const heightOf = (id: number) => Number(plants.get(id)?.style.transform.match(/, (-?\d+)px/)?.[1])
    const orderOf = (id: number) => Number(plants.get(id)?.style.getPropertyValue('--paint-order'))
    const asPainted = () => [...plants.keys()].sort((first, second) => orderOf(first) - orderOf(second))
    const highestFirst = () => [...plants.keys()].sort((first, second) => heightOf(first) - heightOf(second))
    const atHome = asPainted()
    expect(new Set([...plants.keys()].map(orderOf)).size).toBe(plants.size)
    expect(atHome).toEqual(highestFirst())

    for (let step = 0; step < 2; step++) stage.turnBy(-1)
    flushFrames()
    expect(asPainted()).not.toEqual(atHome)
    expect(asPainted()).toEqual(highestFirst())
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

  it('asks the pointer again when the house is reframed under it', () => {
    const [x, y] = spotARoomMovesUnder((stage) => stage.clearLeft(300))
    const { canvas, stage, options } = makeStage()
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 800, 600))
    stage.show(ROOMS)
    resizeTo(800, 600)
    flushFrames()
    canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: y }))
    expect(options.onPoint).not.toHaveBeenCalled()

    stage.clearLeft(300)
    flushFrames()
    expect(options.onPoint).toHaveBeenCalledWith(expect.objectContaining({ roomId: 1 }))
    stage.destroy()
  })

  it('asks the pointer what it is over when a drag lets go, since a drag picks nothing', () => {
    const { canvas, stage, options } = makeStage()
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 800, 600))
    stage.show(ROOMS)
    resizeTo(800, 600)
    flushFrames()

    canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: 400, clientY: 300 }))
    expect(options.onPoint).toHaveBeenLastCalledWith(expect.objectContaining({ roomId: 1 }))
    canvas.dispatchEvent(new PointerEvent('pointerdown', { clientX: 400, clientY: 300, button: 0, buttons: 1 }))
    canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: 5, clientY: 5, buttons: 1 }))
    canvas.dispatchEvent(new PointerEvent('pointerup', { clientX: 5, clientY: 5, button: 0, buttons: 0 }))
    expect(options.onPoint).toHaveBeenLastCalledWith(expect.objectContaining({ roomId: null }))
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

  it('asks the pointer again after a turn that snaps, so a still pointer lights what is now under it', () => {
    const [x, y] = spotARoomMovesUnder((stage) => stage.turnBy(1))

    const { canvas, stage, options } = makeStage()
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 800, 600))
    stage.setReducedMotion(true)
    stage.show(ROOMS)
    resizeTo(800, 600)
    flushFrames()
    canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: y }))
    expect(options.onPoint).not.toHaveBeenCalled()

    stage.turnBy(1)
    flushFrames()
    expect(options.onPoint).toHaveBeenCalledWith(expect.objectContaining({ roomId: 1 }))
    stage.destroy()
  })

  it('lets go of a lit room that a new plan drops, so the house is not left grey', () => {
    let now = 1000
    vi.spyOn(performance, 'now').mockImplementation(() => now)
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const { renderer, stage } = makeStage()
    stage.setReducedMotion(true)
    const two = [...ROOMS, houseRoom({ id: 2, kind: 'kitchen' })]
    stage.show(two)
    resizeTo(800, 600)
    stage.light(2)
    now += 2000
    flushFrames()
    flushFrames()
    expect(houseDimOf(renderer)).toBe(1)

    stage.show(ROOMS)
    vi.runAllTimers()
    now += 2000
    flushFrames()
    flushFrames()
    expect(houseDimOf(renderer)).toBe(0)
    expect(lampsOn(renderer)).toBe(lampsInHouse(renderer))
    stage.destroy()
  })

  it('keeps a room a new plan adds dark while another room is lit', () => {
    let now = 1000
    vi.spyOn(performance, 'now').mockImplementation(() => now)
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const { renderer, stage } = makeStage()
    stage.setReducedMotion(true)
    stage.show(ROOMS)
    resizeTo(800, 600)
    stage.light(1)
    now += 2000
    flushFrames()
    flushFrames()
    const litLamps = lampsOn(renderer)

    stage.show([...ROOMS, houseRoom({ id: 2, kind: 'living' })])
    vi.runAllTimers()
    now += 2000
    flushFrames()
    flushFrames()
    expect(lampsOn(renderer)).toBe(litLamps)
    stage.destroy()
  })

  it('greys and outlines the parts a posture change brings in, in a lit room', () => {
    let now = 1000
    vi.spyOn(performance, 'now').mockImplementation(() => now)
    const { renderer, stage } = makeStage()
    stage.show(ROOMS)
    resizeTo(800, 600)
    stage.light(1)
    now += 2000
    flushFrames()
    flushFrames()
    const unmarked = () => {
      const missing = { grey: 0, glow: 0 }
      houseSceneOf(renderer).traverse((child) => {
        if (!(child instanceof Mesh)) return

        for (const material of [child.material].flat()) if (!material.userData.greys) missing.grey += 1
        if (!child.layers.isEnabled(1)) missing.glow += 1
      })
      return missing
    }
    const before = unmarked()

    const struggling = structuredClone(ROOMS)
    struggling[0].plants[0].look.healthState = 'struggling'
    stage.show(struggling)
    for (let frame = 0; frame < 20; frame += 1) {
      now += 100
      flushFrames()
    }
    expect(unmarked()).toEqual(before)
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

  describe('a room opened on its own', () => {
    const KITCHEN = 2
    const LAST = 4
    const FOUR: HouseRoom[] = [1, KITCHEN, 3, LAST].map((id) =>
      houseRoom({ id, kind: 'living', plants: [housePlant(id * 10)] }),
    )
    const openRoom = (roomId: number) => ({ kind: 'room', roomId }) as const

    let now = 1000
    beforeEach(() => {
      now = 1000
      vi.spyOn(performance, 'now').mockImplementation(() => now)
    })

    function pass(milliseconds: number) {
      for (let passed = 0; passed < milliseconds; passed += 20) {
        now += 20
        flushFrames()
      }
    }

    function standHouse(rooms = FOUR) {
      const made = makeStage()
      vi.spyOn(made.canvas, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 1400, 800))
      made.stage.show(rooms)
      resizeTo(1400, 800)
      flushFrames()
      return made
    }

    function roomGroup(renderer: ReturnType<typeof standInRenderer>, roomId: number): Object3D {
      let found: Object3D | undefined
      houseSceneOf(renderer).traverse((child) => {
        if (child.userData.roomId === roomId && !found) found = child
      })
      if (!found) throw new Error(`no room ${roomId}`)
      return found
    }

    // A room's raised walls stand beside it in the house, straight after it.
    function raisedOf(renderer: ReturnType<typeof standInRenderer>, roomId: number): Object3D {
      const room = roomGroup(renderer, roomId)
      const siblings = room.parent?.children ?? []
      return siblings[siblings.indexOf(room) + 1]
    }

    function isDrawn(object: Object3D): boolean {
      let drawn = false
      object.traverse((child) => {
        if (child instanceof Mesh && child.layers.isEnabled(SHOWN_LAYER)) drawn = true
      })
      return drawn
    }

    const roomsDrawn = (renderer: ReturnType<typeof standInRenderer>) =>
      FOUR.map(({ id }) => id).filter((id) => isDrawn(roomGroup(renderer, id)))
    const gapTo = (renderer: ReturnType<typeof standInRenderer>, roomId: number) =>
      roomGroup(renderer, roomId).position.length()
    const wallsUp = (renderer: ReturnType<typeof standInRenderer>, roomId: number) =>
      1 + raisedOf(renderer, roomId).position.y / RAISED_TRAVEL

    it('ends with that room alone, its walls up, the lights all still there and no frame asked for', () => {
      const { renderer, stage, options } = standHouse()
      const lamps = lampsInHouse(renderer)
      stage.focus(openRoom(LAST))
      pass(1500)

      expect(vi.mocked(options.onRoomArrived).mock.calls).toEqual([[LAST]])
      expect(roomsDrawn(renderer)).toEqual([LAST])
      expect(wallsUp(renderer, LAST)).toBe(1)
      expect(gapTo(renderer, LAST)).toBe(0)
      expect(lampsInHouse(renderer)).toBe(lamps)
      expect(pendingFrames.size).toBe(0)
      stage.destroy()
    })

    it('raises the walls only once the other rooms are clear, and closes up only once they are low', () => {
      const { renderer, stage, options } = standHouse()
      stage.focus(openRoom(LAST))
      const opening: { gap: number; walls: number }[] = []
      const leaving: { gap: number; walls: number }[] = []
      const look = () => ({ gap: gapTo(renderer, 1), walls: wallsUp(renderer, LAST) })
      for (let step = 0; step < 70; step++) {
        pass(20)
        opening.push(look())
      }
      const whole = opening.at(-1)?.gap ?? 0
      const risingFrom = opening.find(({ walls }) => walls > 0.001)
      expect(whole).toBeGreaterThan(CELL)
      expect(risingFrom?.gap).toBeGreaterThanOrEqual(whole * 0.85)

      stage.focus({ kind: 'house' })
      for (let step = 0; step < 90; step++) {
        pass(20)
        leaving.push(look())
      }
      const closingFrom = leaving.find(({ gap }) => gap < whole - 0.001)
      expect(closingFrom?.walls).toBeLessThanOrEqual(0.5)
      expect(leaving.at(-1)).toEqual({ gap: 0, walls: expect.closeTo(0) })
      expect(roomsDrawn(renderer)).toEqual([1, KITCHEN, 3, LAST])
      expect(isDrawn(raisedOf(renderer, LAST))).toBe(false)
      expect(options.onHouseWhole).toHaveBeenCalledOnce()
      expect(pendingFrames.size).toBe(0)
      stage.destroy()
    })

    it('turned back half way, closes up again and reports only that the house is whole, once', () => {
      const { renderer, stage, options } = standHouse()
      stage.focus(openRoom(LAST))
      pass(200)
      stage.focus({ kind: 'house' })
      pass(1500)

      expect(options.onRoomArrived).not.toHaveBeenCalled()
      expect(options.onHouseWhole).toHaveBeenCalledOnce()
      expect(gapTo(renderer, 1)).toBe(0)
      stage.destroy()
    })

    it('turned forward again while leaving, ends open', () => {
      const { renderer, stage, options } = standHouse()
      stage.focus(openRoom(LAST))
      pass(1500)
      stage.focus({ kind: 'house' })
      pass(300)
      stage.focus(openRoom(LAST))
      pass(1500)

      expect(options.onHouseWhole).not.toHaveBeenCalled()
      expect(options.onRoomArrived).toHaveBeenCalledTimes(2)
      expect(roomsDrawn(renderer)).toEqual([LAST])
      expect(wallsUp(renderer, LAST)).toBe(1)
      stage.destroy()
    })

    it('finishes both ways on a machine so slow that one frame outlasts each move', () => {
      const { renderer, stage, options } = standHouse()
      const passSlowly = () => {
        for (let frame = 0; frame < 6; frame++) {
          now += 2000
          flushFrames()
        }
      }
      stage.focus(openRoom(LAST))
      passSlowly()
      expect(wallsUp(renderer, LAST)).toBe(1)

      stage.focus({ kind: 'house' })
      passSlowly()
      expect(options.onHouseWhole).toHaveBeenCalledOnce()
      expect(roomsDrawn(renderer)).toEqual([1, KITCHEN, 3, LAST])
      stage.destroy()
    })

    it('leaves a room with no walls to lower at once', () => {
      const garden = houseRoom({ id: 9, kind: 'garden', outdoor: true })
      const { renderer, stage } = standHouse([...FOUR, garden])
      stage.focus(openRoom(9))
      pass(1500)
      const apart = gapTo(renderer, 1)
      stage.focus({ kind: 'house' })
      pass(60)

      expect(gapTo(renderer, 1)).toBeLessThan(apart)
      stage.destroy()
    })

    it('stands open from its first frame when asked for before it, and under reduced motion', () => {
      const early = makeStage()
      early.stage.show(FOUR)
      early.stage.focus(openRoom(KITCHEN))
      resizeTo(1400, 800)
      flushFrames()
      expect(early.options.onRoomArrived).toHaveBeenCalledWith(KITCHEN)
      expect(roomsDrawn(early.renderer)).toEqual([KITCHEN])
      early.stage.destroy()

      const still = standHouse()
      still.stage.setReducedMotion(true)
      still.stage.focus(openRoom(KITCHEN))
      flushFrames()
      flushFrames()
      expect(still.options.onRoomArrived).toHaveBeenCalledWith(KITCHEN)
      expect(roomsDrawn(still.renderer)).toEqual([KITCHEN])
      expect(wallsUp(still.renderer, KITCHEN)).toBe(1)
      still.stage.destroy()
    })

    it('stays alone through a resize, a posture change and a new plant in another room', () => {
      const { renderer, stage, options } = standHouse()
      stage.focus(openRoom(LAST))
      pass(1500)

      resizeTo(1000, 700)
      flushFrames()
      expect(roomsDrawn(renderer)).toEqual([LAST])

      const thirsty = structuredClone(FOUR)
      thirsty[0].plants[0].look.healthState = 'thirsty'
      thirsty[1].plants.push(housePlant(21))
      stage.show(thirsty)
      pass(1500)
      expect(roomsDrawn(renderer)).toEqual([LAST])
      expect(options.onRoomArrived).toHaveBeenCalledOnce()
      stage.destroy()
    })

    // The house with the last room's plants changed to these, as Home asks for them
    // once the room is the one open.
    const withPlants = (ids: number[]) =>
      FOUR.map((room) => (room.id === LAST ? { ...room, plants: ids.map((id) => housePlant(id)) } : room))

    function plantIn(renderer: ReturnType<typeof standInRenderer>, plantId: number): Object3D | undefined {
      let found: Object3D | undefined
      houseSceneOf(renderer).traverse((child) => {
        if (child.userData.plantId === plantId && !found) found = child
      })
      return found
    }

    it('grows its other plants in once its walls are up, and not before', () => {
      const { renderer, stage } = standHouse()
      stage.focus(openRoom(LAST))
      stage.show(withPlants([40, 41, 42]))

      let wallsAtFirst: number | null = null
      for (let step = 0; step < 100 && wallsAtFirst === null; step++) {
        pass(20)
        if (plantIn(renderer, 41)) wallsAtFirst = wallsUp(renderer, LAST)
      }
      expect(wallsAtFirst).toBe(1)
      expect(plantIn(renderer, 41)?.scale.x).toBeLessThan(0.5)

      pass(1500)
      expect([40, 41, 42].every((id) => isDrawn(plantIn(renderer, id) as Object3D))).toBe(true)
      expect(plantIn(renderer, 41)?.scale.x).toBeGreaterThan(0.5)
      expect(roomsDrawn(renderer)).toEqual([LAST])
      expect(pendingFrames.size).toBe(0)
      stage.destroy()
    })

    it('never grows them in when it is left before its walls are up', () => {
      const { renderer, stage } = standHouse()
      stage.focus(openRoom(LAST))
      stage.show(withPlants([40, 41]))
      pass(200)
      stage.focus({ kind: 'house' })
      stage.show(FOUR)

      for (let step = 0; step < 75; step++) {
        pass(20)
        expect(plantIn(renderer, 41)).toBeUndefined()
      }
      expect(pendingFrames.size).toBe(0)
      stage.destroy()
    })

    it('takes in a new plan at once, though it is still opening', () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      const { canvas, renderer, stage } = standHouse()
      stage.focus(openRoom(LAST))
      pass(200)
      stage.show(withPlants([40, 41]).slice(1))

      expect(canvas.style.opacity).toBe('0')
      vi.runAllTimers()
      pass(1500)
      expect(isDrawn(roomGroup(renderer, LAST))).toBe(true)
      expect(plantIn(renderer, 41)).toBeDefined()
      stage.destroy()
    })

    it('glows round one plant, through a change of posture, and round none once it has gone', () => {
      const { renderer, stage } = standHouse()
      stage.focus(openRoom(LAST))
      stage.show(withPlants([40, 41]))
      pass(3000)
      const GLOW_LAYER = 1
      const glowing = () => {
        const ids = new Set<number | 'other'>()
        houseSceneOf(renderer).traverse((child) => {
          if (!(child instanceof Mesh) || !child.layers.isEnabled(GLOW_LAYER)) return

          const plant = [40, 41].find((id) => plantIn(renderer, id)?.getObjectById(child.id))
          ids.add(plant ?? 'other')
        })
        return [...ids]
      }
      expect(glowing()).toEqual([])

      stage.lightPlant(41)
      pass(300)
      expect(glowing()).toEqual([41])
      stage.lightPlant(40)
      pass(20)
      expect(glowing()).toEqual([40])

      const struggling = withPlants([40, 41])
      struggling[LAST - 1].plants[0].look.healthState = 'struggling'
      stage.show(struggling)
      pass(1500)
      expect(glowing()).toEqual([40])

      // A tile whose plant has no place in the drawing takes the light from both.
      stage.lightPlant(99)
      pass(300)
      expect(glowing()).toEqual([])
      stage.lightPlant(40)
      pass(20)
      expect(glowing()).toEqual([40])

      stage.show(withPlants([41]))
      pass(1500)
      expect(glowing()).toEqual([])
      stage.lightPlant(null)
      pass(500)
      expect(pendingFrames.size).toBe(0)
      stage.destroy()
    })

    it('never glows round the whole room for a plant it does not draw, though the room was lit on the house', () => {
      const { renderer, stage } = standHouse()
      stage.light(LAST)
      pass(300)
      stage.focus(openRoom(LAST))
      stage.light(null)
      pass(1500)
      stage.lightPlant(99)
      pass(300)

      houseSceneOf(renderer).traverse((child) => expect(child.layers.isEnabled(1)).toBe(false))
      stage.destroy()
    })

    it('says which plant the pointer is over once, and again for a still pointer once the room is ready', () => {
      const { canvas, stage, options } = standHouse()
      stage.focus(openRoom(LAST))
      pass(1500)
      const overPlant: [number, number][] = []
      for (let x = 100; x <= 560; x += 10) {
        for (let y = 100; y <= 700; y += 10) {
          canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: y }))
          const [pointed] = vi.mocked(options.onPoint).mock.lastCall ?? []
          if (pointed?.plantId === LAST * 10) overPlant.push([x, y])
        }
      }
      const [clientX, clientY] = overPlant[Math.floor(overPlant.length / 2)]
      canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: 5, clientY: 5 }))
      vi.mocked(options.onPoint).mockClear()
      canvas.dispatchEvent(new PointerEvent('pointermove', { clientX, clientY }))
      canvas.dispatchEvent(new PointerEvent('pointermove', { clientX, clientY }))
      expect(vi.mocked(options.onPoint).mock.calls).toEqual([[{ roomId: null, plantId: LAST * 10 }]])

      stage.focus({ kind: 'house' })
      pass(1500)
      stage.focus(openRoom(LAST))
      vi.mocked(options.onPoint).mockClear()
      canvas.dispatchEvent(new PointerEvent('pointermove', { clientX, clientY }))
      expect(options.onPoint).not.toHaveBeenCalled()
      pass(1500)
      expect(options.onPoint).toHaveBeenLastCalledWith({ roomId: null, plantId: LAST * 10 })

      // Straight to another room, and back, with the pointer never moving.
      for (const id of [KITCHEN, LAST]) {
        stage.focus(openRoom(id))
        pass(1000)
      }
      expect(options.onPoint).toHaveBeenLastCalledWith({ roomId: null, plantId: LAST * 10 })

      // And by steps that snap.
      stage.setReducedMotion(true)
      vi.mocked(options.onPoint).mockClear()
      for (const id of [KITCHEN, LAST]) {
        stage.focus(openRoom(id))
        flushFrames()
      }
      expect(options.onPoint).toHaveBeenLastCalledWith({ roomId: null, plantId: LAST * 10 })
      stage.destroy()
    })

    describe('its tags', () => {
      const RAIL = 84
      const TAG_WIDTH = 220

      // jsdom measures nothing, so each tag is given its width.
      function tagsFor(ids: number[]): Map<number, HTMLElement> {
        return new Map(
          ids.map((id) => {
            const element = document.createElement('div')
            const tag = document.createElement('span')
            Object.defineProperty(tag, 'offsetWidth', { value: TAG_WIDTH })
            element.append(tag)
            return [id, element]
          }),
        )
      }

      // A garden's first places stand close enough for their tags to meet.
      const gardenWith = (ids: number[]) =>
        withPlants(ids).map((room) => (room.id === LAST ? { ...room, kind: 'garden' as const, outdoor: true } : room))

      function openWithTags(ids: number[]) {
        const made = standHouse(gardenWith([40]))
        made.stage.focus(openRoom(LAST))
        made.stage.show(gardenWith(ids))
        const tags = tagsFor(ids)
        made.stage.placeLabels({ rooms: new Map(), plants: new Map(), tags })
        return { ...made, tags: [...tags.values()] }
      }

      const placeOf = (element: HTMLElement) => {
        const [x, y] = element.style.transform.match(/-?\d+/g)?.map(Number) ?? []
        return { x, y }
      }
      const liftOf = (element: HTMLElement) => element.style.getPropertyValue('--lift')

      // None covers another, and that took moving at least one up.
      function expectApart(tags: HTMLElement[]) {
        const places = tags.map(placeOf)
        for (const [index, first] of places.entries()) {
          for (const second of places.slice(index + 1)) {
            const isApart = Math.abs(first.x - second.x) >= TAG_WIDTH || Math.abs(first.y - second.y) >= 20
            expect(isApart).toBe(true)
          }
        }
        expect(tags.some((tag) => liftOf(tag) !== '0px')).toBe(true)
      }
      const isPlaced = (element: HTMLElement) => element.dataset.placed !== undefined

      it('wait for every plant to have grown in, then stay through a later change', () => {
        const { stage, tags } = openWithTags([40, 41, 42])
        pass(500)
        expect(tags.some(isPlaced)).toBe(false)
        pass(2500)
        expect(tags.every(isPlaced)).toBe(true)

        const thirsty = gardenWith([40, 41, 42])
        thirsty[LAST - 1].plants[0].look.healthState = 'thirsty'
        stage.show(thirsty)
        pass(20)
        expect(tags.every(isPlaced)).toBe(true)
        stage.destroy()
      })

      it('of four plants keep between the rail and the details, none covering another', () => {
        const { stage, tags } = openWithTags([40, 41, 42, 43])
        pass(3000)
        const places = tags.map(placeOf)

        for (const { x } of places) {
          expect(x - TAG_WIDTH / 2).toBeGreaterThanOrEqual(RAIL)
          expect(x + TAG_WIDTH / 2).toBeLessThan(leftBlockWidth(1400))
        }
        expectApart(tags)
        stage.destroy()
      })

      it('of five that become four stand apart at once, though the fifth is still fading', () => {
        const { stage, tags } = openWithTags([40, 41, 42, 43, 44])
        stage.setReducedMotion(true)
        pass(3000)
        stage.show(gardenWith([40, 41, 42, 43]))
        pass(20)
        expectApart(tags.slice(0, 4))
        stage.destroy()
      })

      it('of five each sit over their own plant, as only one of them shows', () => {
        const { stage, tags } = openWithTags([40, 41, 42, 43, 44])
        pass(3000)

        expect(tags.map(liftOf)).toEqual(tags.map(() => '0px'))
        stage.destroy()
      })
    })

    it('answers only for its own plants: a click anywhere else does nothing', () => {
      const { canvas, stage, options } = standHouse()
      stage.focus(openRoom(LAST))
      pass(1500)
      vi.mocked(options.onPoint).mockClear()

      for (let x = 0; x <= 1400; x += 20) {
        for (let y = 0; y <= 800; y += 20) {
          canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: y }))
          canvas.dispatchEvent(new PointerEvent('pointerdown', { clientX: x, clientY: y, button: 0, buttons: 1 }))
          canvas.dispatchEvent(new PointerEvent('pointerup', { clientX: x, clientY: y, button: 0 }))
        }
      }
      expect(new Set(vi.mocked(options.onChoosePlant).mock.calls.flat())).toEqual(new Set([LAST * 10]))
      const pointedAt = vi.mocked(options.onPoint).mock.calls.map(([pointed]) => pointed)
      expect(pointedAt.every(({ roomId }) => roomId === null)).toBe(true)
      expect(new Set(pointedAt.map(({ plantId }) => plantId))).toEqual(new Set([LAST * 10, null]))
      for (const unasked of [options.onChooseRoom, options.onChoosePlot, options.onChooseBack]) {
        expect(unasked).not.toHaveBeenCalled()
      }
      stage.destroy()
    })

    it('is chosen by a click on its floor in the whole house, and not while the rooms move', () => {
      const { canvas, stage, options } = standHouse()
      const click = () => {
        canvas.dispatchEvent(new PointerEvent('pointerdown', { clientX: 700, clientY: 400, button: 0, buttons: 1 }))
        canvas.dispatchEvent(new PointerEvent('pointerup', { clientX: 700, clientY: 400, button: 0 }))
      }
      click()
      const chosen =
        vi.mocked(options.onChooseRoom).mock.calls.length + vi.mocked(options.onChoosePlant).mock.calls.length
      expect(chosen).toBe(1)

      stage.focus(openRoom(LAST))
      pass(200)
      click()
      expect(
        vi.mocked(options.onChooseRoom).mock.calls.length + vi.mocked(options.onChoosePlant).mock.calls.length,
      ).toBe(1)
      stage.destroy()
    })

    it('takes every label along with its room, so those of the others leave the canvas', () => {
      const { stage } = standHouse()
      const names = new Map(FOUR.map(({ id }) => [id, document.createElement('div')]))
      const callouts = new Map(FOUR.map(({ id }) => [id * 10, document.createElement('div')]))
      stage.placeLabels({ rooms: names, plants: callouts, tags: new Map() })
      const inSight = (elements: Map<number, HTMLElement>) =>
        [...elements].filter(([, element]) => !element.hasAttribute('data-off-canvas')).map(([id]) => id)
      flushFrames()
      expect(inSight(names)).toHaveLength(4)

      stage.focus(openRoom(LAST))
      pass(1500)
      expect(inSight(names)).toEqual([LAST])
      expect(inSight(callouts)).toEqual([LAST * 10])
      stage.destroy()
    })

    it('gives way to a plant through a fade', () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      const { canvas, renderer, stage, options } = standHouse()
      stage.focus(openRoom(LAST))
      pass(1500)

      stage.focus({ kind: 'plant', plantId: 10 })
      expect(canvas.style.opacity).toBe('0')
      vi.runAllTimers()
      flushFrames()
      expect(canvas.style.opacity).toBe('1')
      expect(roomsDrawn(renderer)).toEqual([1, KITCHEN, 3, LAST])
      expect(options.onHouseWhole).not.toHaveBeenCalled()
      stage.destroy()
    })

    describe('and a step to another', () => {
      const arrivals = (options: ReturnType<typeof standHouse>['options']) =>
        vi.mocked(options.onRoomArrived).mock.calls.map(([roomId]) => roomId)

      function standIn(roomId: number, rooms = FOUR) {
        const made = standHouse(rooms)
        made.stage.focus(openRoom(roomId))
        pass(1500)
        return made
      }

      // How far along the line a room stands from another: below 0, before it.
      const offsetFrom = (renderer: ReturnType<typeof standInRenderer>, roomId: number, fromId: number) => {
        const cornerOf = (id: number) => {
          const room = roomGroup(renderer, id)
          room.updateWorldMatrix(true, true)
          return new Box3().setFromObject(room).min.x
        }
        return Math.sign(cornerOf(roomId) - cornerOf(fromId))
      }

      it('draws both on the way and one once there, without a fade, walls up throughout', () => {
        const { canvas, renderer, stage, options } = standIn(KITCHEN)
        const lamps = lampsInHouse(renderer)
        stage.focus(openRoom(3))
        pass(200)
        expect(canvas.style.opacity).not.toBe('0')
        expect(roomsDrawn(renderer)).toEqual([KITCHEN, 3])
        expect([KITCHEN, 3].map((id) => wallsUp(renderer, id))).toEqual([1, 1])
        expect(arrivals(options)).toEqual([KITCHEN])

        pass(500)
        expect(roomsDrawn(renderer)).toEqual([3])
        expect(isDrawn(raisedOf(renderer, KITCHEN))).toBe(false)
        expect(gapTo(renderer, 3)).toBe(0)
        expect(arrivals(options)).toEqual([KITCHEN, 3])
        expect(lampsInHouse(renderer)).toBe(lamps)
        expect(pendingFrames.size).toBe(0)
        stage.destroy()
      })

      it('goes straight to one far off, past none of those between', () => {
        const { renderer, stage, options } = standIn(1)
        stage.focus(openRoom(LAST))
        pass(200)
        expect(roomsDrawn(renderer)).toEqual([1, LAST])
        expect(offsetFrom(renderer, LAST, 1)).toBe(1)

        pass(500)
        expect(roomsDrawn(renderer)).toEqual([LAST])
        expect(arrivals(options)).toEqual([1, LAST])
        stage.destroy()
      })

      it('turned to a third on the way, ends on that one and says so only of it', () => {
        const { renderer, stage, options } = standIn(1)
        stage.focus(openRoom(KITCHEN))
        pass(200)
        stage.focus(openRoom(3))
        pass(1000)

        expect(roomsDrawn(renderer)).toEqual([3])
        expect(arrivals(options)).toEqual([1, 3])
        stage.destroy()
      })

      it('turned back half way, ends on the one it left', () => {
        const { renderer, stage, options } = standIn(1)
        stage.focus(openRoom(KITCHEN))
        pass(200)
        stage.focus(openRoom(1))
        pass(1000)

        expect(roomsDrawn(renderer)).toEqual([1])
        expect(arrivals(options).at(-1)).toBe(1)
        stage.destroy()
      })

      it('left for the house on the way, closes up whole', () => {
        const { renderer, stage, options } = standIn(1)
        stage.focus(openRoom(KITCHEN))
        pass(200)
        stage.focus({ kind: 'house' })
        pass(2500)

        expect(options.onHouseWhole).toHaveBeenCalledOnce()
        expect(roomsDrawn(renderer)).toEqual([1, KITCHEN, 3, LAST])
        expect([1, KITCHEN, 3, LAST].map((id) => gapTo(renderer, id))).toEqual([0, 0, 0, 0])
        expect([1, KITCHEN].some((id) => isDrawn(raisedOf(renderer, id)))).toBe(false)
        expect(pendingFrames.size).toBe(0)
        stage.destroy()
      })

      it('asked for while the house still comes apart, ends on the second room alone', () => {
        const { renderer, stage, options } = standHouse()
        stage.focus(openRoom(1))
        pass(200)
        stage.focus(openRoom(KITCHEN))
        pass(2000)

        expect(roomsDrawn(renderer)).toEqual([KITCHEN])
        expect(wallsUp(renderer, KITCHEN)).toBe(1)
        expect(arrivals(options)).toEqual([KITCHEN])
        stage.destroy()
      })

      it('comes from below going on and from above going back, in the order of the rooms given', () => {
        const garden = houseRoom({ id: 9, kind: 'garden', outdoor: true })
        // The model builds the garden after the rooms indoors, wherever it is in the house.
        const { renderer, stage } = standIn(1, [FOUR[0], garden, FOUR[1]])
        for (const [from, to, side] of [
          [1, 9, 1],
          [9, KITCHEN, 1],
          [KITCHEN, 9, -1],
        ]) {
          stage.focus(openRoom(to))
          pass(200)
          expect(offsetFrom(renderer, to, from), `${from} to ${to}`).toBe(side)
          pass(800)
        }
        stage.destroy()
      })

      it('grows the new room its other plants only once it is there', () => {
        const { renderer, stage } = standIn(3)
        stage.focus(openRoom(LAST))
        stage.show(withPlants([40, 41]))
        pass(300)
        expect(plantIn(renderer, 41)).toBeUndefined()

        pass(1500)
        expect(isDrawn(plantIn(renderer, 41) as Object3D)).toBe(true)
        expect(roomsDrawn(renderer)).toEqual([LAST])
        stage.destroy()
      })

      it('is there at once under reduced motion', () => {
        const { renderer, stage, options } = standIn(1)
        stage.setReducedMotion(true)
        stage.focus(openRoom(KITCHEN))
        flushFrames()
        flushFrames()

        expect(roomsDrawn(renderer)).toEqual([KITCHEN])
        expect(arrivals(options)).toEqual([1, KITCHEN])
        stage.destroy()
      })
    })

    it('leaves the whole house when it goes from the plan', () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      const { renderer, stage, options } = standHouse()
      stage.focus(openRoom(LAST))
      pass(1500)

      stage.show(FOUR.slice(0, 3))
      vi.runAllTimers()
      pass(100)
      expect([1, KITCHEN, 3].every((id) => isDrawn(roomGroup(renderer, id)) && gapTo(renderer, id) === 0)).toBe(true)
      expect(options.onHouseWhole).toHaveBeenCalledOnce()
      stage.destroy()
    })
  })

  describe('the shut house and its opening', () => {
    const SLOT = { left: 250, top: 150, width: 300, height: 300 }
    let now = 1000

    beforeEach(() => {
      now = 1000
      vi.spyOn(performance, 'now').mockImplementation(() => now)
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    })

    function shutStage(standing: 'shut-lit' | 'opening', rooms: HouseRoom[]) {
      const made = makeStage()
      made.stage.placeShut(SLOT)
      made.stage.stand(standing)
      made.stage.show(rooms)
      resizeTo(800, 600)
      return made
    }

    // The shut house has faded in, the rooms are compiled, and the first frame
    // of the opening has been drawn.
    async function startOpening(rooms = ROOMS) {
      const made = shutStage('opening', rooms)
      now += 300
      await vi.advanceTimersByTimeAsync(300)
      flushFrames()
      flushFrames()
      return made
    }

    function runFor(milliseconds: number) {
      for (let passed = 0; passed < milliseconds; passed += 50) {
        now += 50
        flushFrames()
      }
    }

    function materialsOf(renderer: ReturnType<typeof standInRenderer>) {
      const worn = new Set<Material>()
      houseSceneOf(renderer).traverse((child) => {
        if (child instanceof Mesh) for (const material of [child.material].flat()) worn.add(material)
      })
      const looks = [...worn].map(({ type, transparent, opacity }) => `${type}:${transparent}:${opacity}`)
      return looks.sort()
    }

    it('draws nothing while loading', () => {
      const { renderer, stage, options } = makeStage()
      stage.placeShut(SLOT)
      stage.stand('loading')
      stage.show([])
      resizeTo(800, 600)
      flushFrames()

      expect(renderer.render).not.toHaveBeenCalled()
      expect(options.onDrawn).not.toHaveBeenCalled()
      stage.destroy()
    })

    it('draws the shut house once, then no frames while it stands still', () => {
      const { renderer, stage, options } = shutStage('shut-lit', [])
      flushFrames()
      const drawn = renderer.render.mock.calls.length
      flushFrames()

      expect(vi.mocked(options.onDrawn).mock.calls).toEqual([['shut']])
      expect(renderer.render).toHaveBeenCalledTimes(drawn)
      expect(pendingFrames.size).toBe(0)
      stage.destroy()
    })

    it('answers no pointer while the house is shut', () => {
      const { canvas, stage, options } = shutStage('shut-lit', [])
      canvas.dispatchEvent(new PointerEvent('pointerdown', { clientX: 400, clientY: 300, button: 0, buttons: 1 }))
      canvas.dispatchEvent(new PointerEvent('pointerup', { clientX: 400, clientY: 300, button: 0 }))

      expect(options.onChoosePlot).not.toHaveBeenCalled()
      stage.destroy()
    })

    it('opens from the shut house to the rooms, reports it once, and leaves the house as if never opened', async () => {
      const { renderer, stage, options } = await startOpening()
      expect(vi.mocked(options.onDrawn).mock.calls).toEqual([['shut'], ['house']])
      expect(options.onOpened).not.toHaveBeenCalled()

      runFor(2000)
      expect(options.onOpened).toHaveBeenCalledOnce()
      stage.stand('open')
      runFor(500)
      expect(options.onOpened).toHaveBeenCalledOnce()
      expect(pendingFrames.size).toBe(0)

      const plain = makeStage()
      plain.stage.show(ROOMS)
      resizeTo(800, 600)
      expect(materialsOf(renderer)).toEqual(materialsOf(plain.renderer))
      stage.destroy()
      plain.stage.destroy()
    })

    it('stands still, asking for no frames, until its rooms are compiled', async () => {
      const made = makeStage()
      made.renderer.compileAsync.mockReturnValue(new Promise(() => {}))
      made.stage.placeShut(SLOT)
      made.stage.stand('opening')
      made.stage.show(ROOMS)
      resizeTo(800, 600)
      now += 300
      await vi.advanceTimersByTimeAsync(300)
      runFor(3000)

      expect(pendingFrames.size).toBe(0)
      expect(made.options.onOpened).not.toHaveBeenCalled()
      made.stage.destroy()
    })

    it('ends at once when asked, and reports that once too', async () => {
      const { stage, options } = await startOpening()
      runFor(200)
      stage.finishOpening()
      stage.finishOpening()
      runFor(2000)

      expect(options.onOpened).toHaveBeenCalledOnce()
      stage.destroy()
    })

    it('ends before it takes in a new plan, reporting it once', async () => {
      const { stage, options } = await startOpening()
      runFor(200)
      stage.show([...ROOMS, houseRoom({ id: 2, kind: 'kitchen' })])
      await vi.runAllTimersAsync()
      runFor(2000)

      expect(options.onOpened).toHaveBeenCalledOnce()
      stage.destroy()
    })

    it('says nothing of an opening the house no longer needs', async () => {
      const { stage, options } = await startOpening()
      runFor(200)
      stage.stand('shut-unlit')
      await vi.runAllTimersAsync()
      runFor(2000)

      expect(options.onOpened).not.toHaveBeenCalled()
      expect(vi.mocked(options.onDrawn).mock.lastCall).toEqual(['shut'])
      stage.destroy()
    })

    it('chooses nothing by the press that ended it', async () => {
      const { canvas, stage, options } = await startOpening()
      vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 800, 600))
      const at = { clientX: 400, clientY: 300, button: 0 }
      const pressAndRelease = (between = () => {}) => {
        canvas.dispatchEvent(new PointerEvent('pointerdown', { ...at, buttons: 1 }))
        between()
        canvas.dispatchEvent(new PointerEvent('pointerup', at))
      }
      stage.focus({ kind: 'plant', plantId: 1 })

      pressAndRelease(() => {
        stage.finishOpening()
        stage.stand('open')
      })
      expect(options.onChooseBack).not.toHaveBeenCalled()

      pressAndRelease()
      expect(options.onChooseBack).toHaveBeenCalledOnce()
      stage.destroy()
    })

    it('moves nothing under reduced motion: the rooms are simply there, and it is reported', () => {
      const { renderer, stage, options } = makeStage()
      stage.setReducedMotion(true)
      stage.placeShut(SLOT)
      stage.stand('opening')
      stage.show(ROOMS)
      resizeTo(800, 600)
      flushFrames()

      expect(vi.mocked(options.onDrawn).mock.calls).toEqual([['house']])
      expect(options.onOpened).toHaveBeenCalledOnce()
      expect(renderer.compileAsync).not.toHaveBeenCalled()
      flushFrames()
      expect(pendingFrames.size).toBe(0)
      stage.destroy()
    })
  })
})
