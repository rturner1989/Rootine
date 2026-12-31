import {
  type Material,
  Mesh,
  type Object3D,
  PointLight,
  type WebGLProgramParametersWithUniforms,
  type WebGLRenderer,
} from 'three'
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
    onHeroHome: vi.fn(),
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
      onHeroHome: vi.fn(),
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
    expect(options.onHeroHome).not.toHaveBeenCalled()
    now += 1000
    flushFrames()
    flushFrames()
    expect(options.onHeroHome).toHaveBeenCalledOnce()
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
    stage.placeLabels({ rooms: new Map(), plants })
    resizeTo(800, 600)
    flushFrames()

    const heightOf = (element: HTMLElement) => Number(element.style.transform.match(/, (-?\d+)px/)?.[1])
    function heightsAsPainted() {
      const orderOf = (element: HTMLElement) => Number(element.style.getPropertyValue('--paint-order'))
      return [...plants.values()].sort((first, second) => orderOf(first) - orderOf(second)).map(heightOf)
    }
    const atHome = heightsAsPainted()
    expect(atHome).toEqual([...atHome].sort((first, second) => first - second))
    expect(new Set([...plants.values()].map((element) => element.style.getPropertyValue('--paint-order'))).size).toBe(4)

    stage.turnBy(1)
    flushFrames()
    const turned = heightsAsPainted()
    expect(turned).not.toEqual(atHome)
    expect(turned).toEqual([...turned].sort((first, second) => first - second))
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
