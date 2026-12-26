import {
  type Box3,
  Mesh,
  NoToneMapping,
  OrthographicCamera,
  PCFShadowMap,
  PlaneGeometry,
  Scene,
  ShadowMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three'
import type { HouseRoom } from '../utils/house'
import { DURATION } from '../utils/motion'
import { buildHouse, type HouseModel } from './house/builder'
import { createSunnyLight, SUN_DIRECTION, VIEW_DIRECTION } from './light'

// Everything that needs a canvas: the renderer, the frames, the size and the
// listeners. Created on a canvas, given rooms, destroyed. It draws only when
// something changed, so a still house costs nothing.

// With no perspective the distance changes nothing on screen; it only has to
// keep the house in front of the camera.
const CAMERA_DISTANCE = 500
const FRAME_MARGIN = 1.06
const MOST_PIXELS = 2
const GROUND_SHADOW = 0.13
const SHADOW_MAP = 2048
const BIG_SHADOW_MAP = 4096
// Past this reach (half the house's diagonal, in metres) the shadow map doubles.
const BIG_HOUSE = 8

export type StageOptions = {
  onFirstFrame: () => void
  onLost: () => void
  createRenderer?: (canvas: HTMLCanvasElement) => WebGLRenderer
}

export type Stage = {
  show: (rooms: HouseRoom[]) => void
  clearLeft: (pixels: number) => void
  destroy: () => void
}

function renderOn(canvas: HTMLCanvasElement): WebGLRenderer {
  return new WebGLRenderer({ canvas, antialias: true, alpha: true })
}

export function createStage(canvas: HTMLCanvasElement, options: StageOptions): Stage {
  const renderer = (options.createRenderer ?? renderOn)(canvas)
  renderer.setClearColor(0x000000, 0)
  renderer.toneMapping = NoToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  renderer.shadowMap.autoUpdate = false

  const scene = new Scene()
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, CAMERA_DISTANCE * 4)
  const { sky, sun } = createSunnyLight()
  sun.castShadow = true
  sun.shadow.radius = 1.5
  sun.shadow.bias = -0.0002
  sun.shadow.normalBias = 0.03
  scene.add(sky, sun, sun.target)
  const groundMaterial = new ShadowMaterial({ opacity: GROUND_SHADOW })
  const ground = new Mesh(new PlaneGeometry(400, 400), groundMaterial)
  ground.rotation.x = -Math.PI / 2
  ground.position.y = -0.2
  ground.receiveShadow = true
  scene.add(ground)

  let model: HouseModel | null = null
  let leftClear = 0
  let frame: number | null = null
  let fadeTimer: ReturnType<typeof setTimeout> | null = null
  let pendingRooms: HouseRoom[] | null = null
  let hasDrawn = false
  let isLost = false
  const size = new Vector2()

  canvas.style.opacity = '0'
  canvas.style.transition = `opacity ${DURATION.large}s var(--ease-enter)`

  function requestFrame() {
    if (frame !== null || isLost) return

    frame = requestAnimationFrame(draw)
  }

  function draw() {
    frame = null
    if (document.hidden || !model || size.x === 0 || size.y === 0) return

    renderer.render(scene, camera)
    if (hasDrawn) return

    hasDrawn = true
    canvas.style.opacity = '1'
    options.onFirstFrame()
  }

  // Fits the house's bounds, as the camera sees them, into the canvas less the
  // strip on its left that the cards cover.
  function frameHouse() {
    if (!model || size.x === 0 || size.y === 0) return

    const centre = model.bounds.getCenter(new Vector3()).setY(0.7)
    camera.position.copy(centre).add(VIEW_DIRECTION.clone().setLength(CAMERA_DISTANCE))
    camera.lookAt(centre)
    camera.updateMatrixWorld()
    const { low, high } = seenFrom(model.bounds, camera)
    const halfWidth = ((high.x - low.x) / 2) * FRAME_MARGIN
    const halfHeight = ((high.y - low.y) / 2) * FRAME_MARGIN
    const usableWidth = Math.max(1, size.x - leftClear)
    const viewHalfHeight = Math.max(halfHeight, halfWidth / (usableWidth / size.y))
    const metresPerPixel = (viewHalfHeight * 2) / size.y
    const middleX = (low.x + high.x) / 2 - (leftClear / 2) * metresPerPixel
    const middleY = (low.y + high.y) / 2
    const viewHalfWidth = viewHalfHeight * (size.x / size.y)
    camera.left = middleX - viewHalfWidth
    camera.right = middleX + viewHalfWidth
    camera.top = middleY + viewHalfHeight
    camera.bottom = middleY - viewHalfHeight
    camera.updateProjectionMatrix()
    aimSun(model.bounds)
  }

  // The sun stands over the viewer's shoulder, and its shadow box grows with the house.
  function aimSun(bounds: Box3) {
    const centre = bounds.getCenter(new Vector3())
    const reach = bounds.getSize(new Vector3()).setY(0).length() / 2 + 3
    sun.position.copy(centre).add(new Vector3(...SUN_DIRECTION).setLength(reach * 1.6))
    sun.target.position.copy(centre)
    sun.target.updateMatrixWorld()
    const shadow = sun.shadow.camera
    shadow.left = -reach
    shadow.right = reach
    shadow.top = reach
    shadow.bottom = -reach
    shadow.near = 1
    shadow.far = reach * 4
    shadow.updateProjectionMatrix()
    const mapSize = reach - 3 > BIG_HOUSE ? BIG_SHADOW_MAP : SHADOW_MAP
    if (sun.shadow.mapSize.x !== mapSize) {
      sun.shadow.mapSize.set(mapSize, mapSize)
      sun.shadow.map?.dispose()
      sun.shadow.map = null
    }
    renderer.shadowMap.needsUpdate = true
  }

  function setModel(rooms: HouseRoom[]) {
    if (model) {
      scene.remove(model.object)
      model.dispose()
    }
    model = buildHouse(rooms)
    scene.add(model.object)
    frameHouse()
    requestFrame()
  }

  // Rooms that arrive while the house fades out are kept, and the newest is the
  // plan built, so a change undone within the fade still ends on the right house.
  function replan(rooms: HouseRoom[]) {
    pendingRooms = rooms
    canvas.style.opacity = '0'
    fadeTimer = setTimeout(() => {
      fadeTimer = null
      const latest = pendingRooms ?? rooms
      pendingRooms = null
      setModel(latest)
      canvas.style.opacity = '1'
    }, DURATION.large * 1000)
  }

  function show(rooms: HouseRoom[]) {
    if (pendingRooms) {
      pendingRooms = rooms
      return
    }

    if (!model) {
      setModel(rooms)
      return
    }

    const change = model.update(rooms)
    if (change === 'replan') replan(rooms)
    if (change !== 'postures') return

    renderer.shadowMap.needsUpdate = true
    requestFrame()
  }

  // setSize clears the canvas, so the house is drawn again at once rather than
  // on the next frame, which would paint the cleared canvas first.
  function resize(width: number, height: number) {
    size.set(width, height)
    if (width === 0 || height === 0) return

    const pixelRatio = Math.min(window.devicePixelRatio, MOST_PIXELS)
    if (renderer.getPixelRatio() !== pixelRatio) renderer.setPixelRatio(pixelRatio)
    renderer.setSize(width, height, false)
    frameHouse()
    if (frame !== null) cancelAnimationFrame(frame)
    frame = null
    draw()
  }

  // A sharper screen, or zoom, changes the pixel ratio without always changing
  // the canvas's size, so the ratio is watched on its own.
  let pixelRatioQuery: MediaQueryList | null = null
  function watchPixelRatio() {
    pixelRatioQuery?.removeEventListener('change', onPixelRatio)
    pixelRatioQuery = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`)
    pixelRatioQuery.addEventListener('change', onPixelRatio)
  }
  function onPixelRatio() {
    resize(size.x, size.y)
    watchPixelRatio()
  }

  const observer = new ResizeObserver(([entry]) => resize(entry.contentRect.width, entry.contentRect.height))
  observer.observe(canvas)
  resize(canvas.clientWidth, canvas.clientHeight)
  watchPixelRatio()

  function onVisibility() {
    if (!document.hidden) requestFrame()
  }
  function onLost(event: Event) {
    event.preventDefault()
    if (isLost) return

    isLost = true
    options.onLost()
  }
  document.addEventListener('visibilitychange', onVisibility)
  canvas.addEventListener('webglcontextlost', onLost)

  return {
    show,
    clearLeft: (pixels) => {
      leftClear = pixels
      frameHouse()
      requestFrame()
    },
    destroy: () => {
      if (frame !== null) cancelAnimationFrame(frame)
      if (fadeTimer) clearTimeout(fadeTimer)
      observer.disconnect()
      pixelRatioQuery?.removeEventListener('change', onPixelRatio)
      document.removeEventListener('visibilitychange', onVisibility)
      canvas.removeEventListener('webglcontextlost', onLost)
      model?.dispose()
      model = null
      ground.geometry.dispose()
      groundMaterial.dispose()
      sun.shadow.map?.dispose()
      renderer.dispose()
    },
  }
}

function seenFrom(bounds: Box3, camera: OrthographicCamera): { low: Vector2; high: Vector2 } {
  const low = new Vector2(Infinity, Infinity)
  const high = new Vector2(-Infinity, -Infinity)
  for (const cornerX of [bounds.min.x, bounds.max.x]) {
    for (const cornerY of [bounds.min.y, bounds.max.y]) {
      for (const cornerZ of [bounds.min.z, bounds.max.z]) {
        const corner = new Vector3(cornerX, cornerY, cornerZ).applyMatrix4(camera.matrixWorldInverse)
        low.min(new Vector2(corner.x, corner.y))
        high.max(new Vector2(corner.x, corner.y))
      }
    }
  }
  return { low, high }
}
