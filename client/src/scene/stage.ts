import {
  Box3,
  NoToneMapping,
  type Object3D,
  OrthographicCamera,
  PCFShadowMap,
  Plane,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three'
import { leftBlockWidth, RAIL_PX, roomFrame } from '../utils/house/layout'
import { type HouseRoom, MOST_TAGS } from '../utils/house/rooms'
import type { HouseStanding } from '../utils/house/standing'
import { detailsTextWidth, LABEL_HEADROOM_PX } from '../utils/house/view'
import { DURATION } from '../utils/motion'
import { createGlow } from './glow'
import { buildHouse, type HouseModel } from './house/builder'
import { createGreying } from './house/greying'
import {
  betweenPlaces,
  inSight,
  LIST_STEP,
  type Line,
  listedCorner,
  placeOnLine,
  ROOMS_CLEAR_AT,
  separation,
  WALLS_LOW_AT,
} from './house/line'
import { createOpening, type Opening } from './house/opening'
import { CELL, RAISED_TRAVEL } from './house/plan'
import { createShutHouse, SHUT_FRAME, SHUT_SHADOW_REACH, type ShutModel } from './house/shut'
import { isOffCanvas, paintOrder, stackCallouts } from './labels'
import { setDrawn } from './layers'
import { aimSunAt, castShadows, createGround, createSunnyLight, VIEW_DIRECTION } from './light'
import { createTween, HAND, type Tween } from './motion'
import { createPace, DRAWN_SHARES, waitForDrawing } from './pace'
import {
  clampTilt,
  clampTurn,
  type Extent,
  HOME_TILT,
  isAtLimit,
  isAtTiltLimit,
  type Slot,
  TILT_STEP,
  TURN_STEP,
  type View,
  viewFor,
  viewForSlot,
} from './view'

// Everything that needs a canvas: the renderer, the frames, the size and the
// listeners. Created on a canvas, given rooms, told what to show, destroyed. It
// draws only when something changed or is moving, so a still house costs nothing.

// With no perspective the distance changes nothing on screen; it only has to
// keep the house in front of the camera.
const CAMERA_DISTANCE = 500
const FRAME_MARGIN = 1.06
const MOST_PIXELS = 2
const SHADOW_MAP = 2048
const BIG_SHADOW_MAP = 4096
// Past this reach (half the house's diagonal, in metres) the shadow map doubles.
const BIG_HOUSE = 8
// A press that moves less than this many pixels is a click, not a drag.
const CLICK_SLOP = 5
// The ground is the underside of the rooms' floors; the shut house stands on it too.
const HOUSE_GROUND = -0.2
// Nothing is drawn below it, so an opened room's walls can rise from out of sight.
// There from the start: adding a plane later rebuilds every material.
const ABOVE_GROUND = new Plane(new Vector3(0, 1, 0), 0.005 - HOUSE_GROUND)
const FLOOR = new Plane(new Vector3(0, 1, 0), 0)
// A room's label sits near its front corner; callouts that would overlap stack
// this many pixels apart.
const ROOM_LABEL_AT = new Vector3(3, 0.05, 3)
const CALLOUT_RISE = 27
// How far apart tags stand when one has to move up off another.
const TAG_RISE = 20
// Clear space between a long tag and the details beside the room.
const TAG_GAP_PX = 8
// How near, in pixels, a pointer must come to a plant to point at it.
const PLANT_REACH = 18
// The highest a focused callout's point may sit: low enough that the callout,
// drawn above its point, stays inside the drawing.
const FOCUSED_TOP = 40
// A pot's top radius in metres (shapes.ts), how much wider than it its ring is,
// and the smallest ring worth drawing.
const POT_RADIUS = 0.2
const RING_SPREAD = 1.7
const MIN_RING_PX = 16
const SHADE_LIT = 0.95
const SHADE_DIM = 0.08
// Brought forward, the house shrinks a little toward its back corner and greys
// light, and the plant leaves its place for a spot just outside the house's
// front-right side, drawn at its hero size in its colours, so the house stands
// behind it, up and to the left. Its colour reaches this far past its own outline.
const HOUSE_BEHIND = 0.82
// How far outside that side the plant stands, in metres: close enough that the
// house's bottom-right part stands behind it.
const HERO_STEP_OUT = 0.3
// The plant's height as a share of the canvas, and its gap to the words, in px.
const HERO_SHARE_OF_HEIGHT = 0.62
const HERO_GAP_PX = 32
const HERO_COLOUR_SPILL = 0.05
// A room's height as it is framed when opened, its slab and its raised walls.
const ROOM_FLOOR = -0.2
const ROOM_TOP = 2.6
// What the sun's box reaches past a room or house, for the shadows they throw.
const SHADOW_MARGIN = 3

export type PointedAt = { roomId: number | null; plantId: number | null }
// Not yet asked: differs from every real answer, empty space included, so the
// next pointer move is always reported.
const UNKNOWN: PointedAt = { roomId: -1, plantId: -1 }
export type ViewState = { turned: boolean; atLeft: boolean; atRight: boolean; atAbove: boolean; atLevel: boolean }
// plants: the callouts over the whole house. tags: the marks over an opened room's plants.
export type Labels = {
  rooms: Map<number, HTMLElement>
  plants: Map<number, HTMLElement>
  tags: Map<number, HTMLElement>
}
// The part of the canvas labels keep inside: past leftClear, and as far as width.
type LabelBounds = { leftClear: number; top: number; width: number; height: number }

// What the drawing shows: the whole house, a plant brought forward of it, or one
// room opened on its own.
export type FocusView = { kind: 'house' } | { kind: 'plant'; plantId: number } | { kind: 'room'; roomId: number }

// What the canvas shows. The shut house takes the rooms' place on it, never
// stands beside them, but for the length of the opening.
export type Scenery = 'nothing' | 'shut' | 'house'

// onDrawn: each time what the canvas shows becomes one or the other. onOpened:
// once for each opening, finished early or not. onRoomArrived: an opened room
// stands alone on a canvas that shows. onHouseWhole: after a plant or a room,
// everything is back in its place.
export type StageOptions = {
  onDrawn: (drawn: 'shut' | 'house') => void
  onOpened: () => void
  onLost: () => void
  onPoint: (pointed: PointedAt) => void
  onChoosePlant: (plantId: number) => void
  onChoosePlot: () => void
  onChooseRoom: (roomId: number) => void
  onChooseBack: () => void
  onRoomArrived: (roomId: number) => void
  onHouseWhole: () => void
  onView: (view: ViewState) => void
  createRenderer?: (canvas: HTMLCanvasElement) => WebGLRenderer
  whenDrawn?: () => Promise<void>
}

// stand says how the house is standing; placeShut where the shut house goes.
// finishOpening ends an opening at once, and does nothing at any other time.
// lightPlant puts the glow round one plant of an opened room, or round none.
export type Stage = {
  show: (rooms: HouseRoom[]) => void
  stand: (standing: HouseStanding) => void
  placeShut: (slot: Slot) => void
  finishOpening: () => void
  clearLeft: (pixels: number) => void
  clearTop: (pixels: number) => void
  light: (roomId: number | null) => void
  lightPlant: (plantId: number | null) => void
  turnBy: (direction: -1 | 1) => void
  tiltBy: (direction: -1 | 1) => void
  resetView: () => void
  setReducedMotion: (isReduced: boolean) => void
  placeLabels: (labels: Labels) => void
  placePlot: (element: HTMLElement | null) => void
  hoverPlot: (isHovered: boolean) => void
  focus: (view: FocusView) => void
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
  renderer.clippingPlanes = [ABOVE_GROUND]

  const scene = new Scene()
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, CAMERA_DISTANCE * 4)
  const { sky, sun } = createSunnyLight()
  castShadows(sun)
  scene.add(sky, sun, sun.target)
  const ground = createGround()
  scene.add(ground.mesh)
  const greying = createGreying()
  const glow = createGlow()
  const raycaster = new Raycaster()

  let model: HouseModel | null = null
  let drawnBoxes: Box3[] = []
  let leftClear = 0
  let topClear = 0
  let frame: number | null = null
  let fadeTimer: ReturnType<typeof setTimeout> | null = null
  let latestRooms: HouseRoom[] = []
  let standing: HouseStanding = 'open'
  let scenery: Scenery = 'nothing'
  // Whether the canvas has faded in, when it did, and what was last reported.
  let isVisible = false
  let visibleSince = 0
  let reported: Scenery = 'nothing'
  let shut: ShutModel | null = null
  let isShutLit = true
  // Where the page wants the shut house, where it is drawn, and the canvas size
  // the first was measured on.
  let shutSlot: Slot | null = null
  let drawnSlot: Slot | null = null
  let measuredOn = ''
  // An opening stands ready, still shut, until the rooms are compiled; its clock
  // starts with the first frame after that.
  let opening: Opening | null = null
  let isOpeningReady = false
  let openingSince: number | null = null
  let hasOpened = false
  let liftTimer: ReturnType<typeof setTimeout> | null = null
  let isLost = false
  let isReduced = false
  let view: View = { centreX: 0, centreY: 0, halfHeight: 1 }
  // The view of the whole house and the view of it stepped back behind a plant
  // forward; the camera moves between them as `behind` goes from 0 to 1.
  let homeView: View = view
  let focusView: View = view
  // The view of the room at the line's anchor, how far apart the line's rooms
  // stand, and how far down the view each next one is.
  let roomView: View = view
  let listStep = LIST_STEP
  let stepDown = 0
  let heroSpot: Vector3 | null = null
  const size = new Vector2()

  const turn = createTween(0)
  const tilt = createTween(HOME_TILT)
  const dim = createTween(0)
  const litNow = { roomId: null as number | null, share: createTween(0) }
  const glowStrength = createTween(0)
  // The plant the glow is round, kept while it fades; null when it is a room's.
  let glowPlantId: number | null = null
  // Each room's own light, so its lamps ease out and back in.
  const roomLight = new Map<number, Tween>()
  const litBefore = { roomId: null as number | null, share: createTween(0) }
  const pose = createTween(1)
  // behind: how far the house has stepped back (shrunk, grey, lamps out);
  // forward: how far the plant in front has come out of its place.
  const behind = createTween(0)
  const forward = createTween(0)
  // The plot is not part of the arrival: it fades in once the rooms have landed.
  const plotShown = createTween(1)
  // apart: how far the house has come apart round the opened room. Where every
  // room stands and the camera follow from it. risen: how far the opened room's
  // walls are up, on a clock of its own, started by turnTheMove.
  // along: where the camera is on the line of rooms (house/line.ts).
  const apart = createTween(0)
  const risen = createTween(0)
  const along = createTween(0)
  // As the rail lists them. The model's own rooms run indoors first, then outdoors.
  let houseOrder: number[] = []
  let focused: FocusView = { kind: 'house' }
  let heroId: number | null = null
  // The opened room, the newest one asked for, until the house has closed round it
  // again. The anchor is the one before it until the camera has reached it.
  let openRoomId: number | null = null
  let anchorRoomId: number | null = null
  // The rooms drawn while the house is apart. Null while every room is, each in
  // its true place: as the house comes apart or closes.
  let line: Line | null = null
  // The rooms opened since the house last stood whole or a step landed: their
  // walls are up together.
  let raisedRooms = new Set<number>()
  let isRoomAlone = false
  let wasParting = false
  // Rooms handed over while one was opening wait until its walls are up, so its
  // other plants grow in last.
  let isHolding = false
  let wasRoomReady = false
  let arrivedRoomId: number | null = null
  let isAway = false

  let labels: Labels = { rooms: new Map(), plants: new Map(), tags: new Map() }
  let plotElement: HTMLElement | null = null
  const plotHover = { button: false, drawing: false }
  const labelWidths = new Map<HTMLElement, number>()
  const written = new WeakMap<HTMLElement, string>()
  let pointed: PointedAt = { roomId: null, plantId: null }
  let reportedView = ''
  let press: { x: number; y: number; turn: number; tilt: number; isDrag: boolean } | null = null
  // Where the pointer last was over the canvas, so a view that moves under a
  // still pointer can ask again what it is over.
  let lastPointer: { x: number; y: number } | null = null
  // The turn and pose the shadow map was last drawn for: a snap (a drag, reduced
  // motion) changes them without a tween, so the map is compared, not timed.
  let drawnShadows = ''
  // What the pointer itself last picked, so a turning view re-reports only a real
  // change under it and never takes the light back from focus.
  let lastPicked: PointedAt = UNKNOWN
  // The turn and tilt the pointer was last checked at, and whether the last
  // frame was still easing a posture.
  let pickedAt = ''
  let wasPosing = false
  let wasFocusing = false
  // Whether the last frame asked for the next, and how much of the full drawing
  // this machine has had to give up so far. It is never given back: going up
  // and down would flicker.
  let isMoving = false
  let stepsDown = 0
  const pace = createPace({
    whenDrawn: options.whenDrawn ?? (() => waitForDrawing(renderer.getContext() as WebGL2RenderingContext)),
    onSlow: drawLess,
  })

  canvas.style.opacity = '0'
  canvas.style.transition = `opacity ${DURATION.large}s var(--ease-enter)`

  function requestFrame() {
    if (frame !== null || isLost) return

    frame = requestAnimationFrame(draw)
  }

  function draw() {
    frame = null
    if (document.hidden || size.x === 0 || size.y === 0) return

    if (scenery === 'shut') drawShut()
    if (scenery === 'house') drawHouse()
    reveal()
    reportMove()
  }

  // Only once the canvas shows what it says: a move made while it was faded out
  // is over before anyone could have seen it.
  function reportMove() {
    if (!isVisible || fadeTimer) return

    if (focused.kind === 'room' && apart.value === 1 && !isStepping() && arrivedRoomId !== focused.roomId) {
      arrivedRoomId = focused.roomId
      options.onRoomArrived(focused.roomId)
    }
    if (!isAway || focused.kind !== 'house' || heroId !== null || openRoomId !== null) return

    isAway = false
    options.onHouseWhole()
  }

  // The canvas fades in with the first frame of whatever it now holds.
  function reveal() {
    if (scenery === 'nothing' || fadeTimer) return

    if (!isVisible) {
      isVisible = true
      visibleSince = performance.now()
      canvas.style.opacity = '1'
    }
    if (reported !== scenery) {
      reported = scenery
      options.onDrawn(scenery)
    }
    if (standing !== 'opening') return

    if (scenery === 'shut') openWhenSeen()
    else if (!opening) finishOpening()
  }

  function drawShut() {
    if (!shut || !drawnSlot) return

    const { half, lookAt } = SHUT_FRAME
    camera.position.copy(lookAt).add(cameraAt(0, HOME_TILT))
    camera.lookAt(lookAt)
    camera.updateMatrixWorld()
    view = viewForSlot({ minX: -half, maxX: half, minY: -half, maxY: half }, drawnSlot, {
      width: size.x,
      height: size.y,
    })
    setCameraView()
    aimSunAt(sun, lookAt, SHUT_SHADOW_REACH)
    setShadowSize(SHADOW_MAP)
    renderer.shadowMap.needsUpdate = true
    renderer.render(scene, camera)
  }

  // The camera already looks at the open house, so the shut one is resized and
  // moved along the ground to cover the same part of the page as before.
  function placeShutInHouse() {
    if (!shut || !drawnSlot) return

    const metresPerPixel = (view.halfHeight * 2) / size.y
    const scale = (metresPerPixel * drawnSlot.width) / (SHUT_FRAME.half * 2)
    const middle = new Vector2(
      ((drawnSlot.left + drawnSlot.width / 2) / size.x) * 2 - 1,
      1 - ((drawnSlot.top + drawnSlot.height / 2) / size.y) * 2,
    )
    raycaster.setFromCamera(middle, camera)
    const lookAtHeight = HOUSE_GROUND + SHUT_FRAME.lookAt.y * scale
    const at = raycaster.ray.intersectPlane(new Plane(new Vector3(0, 1, 0), -lookAtHeight), new Vector3())
    if (!at) return

    shut.stand.scale.setScalar(scale)
    shut.stand.position.set(at.x, HOUSE_GROUND, at.z)
  }

  function poseOpening(now: number) {
    if (!opening) return

    if (isOpeningReady && openingSince === null) openingSince = now
    const elapsed = openingSince === null ? 0 : (now - openingSince) / 1000
    opening.pose(elapsed)
    renderer.shadowMap.needsUpdate = true
    if (elapsed >= opening.total) finishOpening()
  }

  function drawHouse() {
    if (isHolding && !isRoomComing()) show(latestRooms)
    if (!model) return

    const now = performance.now()
    poseOpening(now)
    const isPlotArriving = plotShown.step(now)
    const isTurning = [turn.step(now), tilt.step(now)].some(Boolean)
    const roomsEasing = [...roomLight.values()].map((tween) => tween.step(now))
    const isLighting = [
      dim.step(now),
      litNow.share.step(now),
      litBefore.share.step(now),
      glowStrength.step(now),
      ...roomsEasing,
    ].some(Boolean)
    const isPosing = pose.step(now)
    if (isPosing || pose.value === 1) model.pose(pose.value)
    const isFocusing = [behind.step(now), forward.step(now)].some(Boolean)
    // Also on the frame after the tweens end, which they report as still.
    if (isFocusing || wasFocusing || behind.value > 0) {
      placeForward()
      view = viewBetween()
      renderer.shadowMap.needsUpdate = true
    }
    wasFocusing = isFocusing
    if (!isFocusing && forward.value === 0 && focused.kind !== 'plant' && heroId !== null) {
      settleHero()
      heroId = null
    }
    const isOnItsWay = [apart.step(now), risen.step(now), along.step(now)].some(Boolean)
    // Landed first: the way out starts from the line laid round the open room.
    landStep()
    const isParting = turnTheMove() || isOnItsWay
    if (isParting || wasParting) {
      placeRooms()
      view = viewBetween()
      renderer.shadowMap.needsUpdate = true
    }
    wasParting = isParting
    // A posture change rebuilds a plant's leaves, on every frame of the ease
    // and once more as it ends, and a rebuilt mesh is not on the glow's layer.
    if (isPosing || wasPosing) glow.setGlowing(null)
    // Nor is it left out with the rest of its room.
    if (isPosing || wasPosing) leaveOthersOut()
    wasPosing = isPosing
    const shadowKey = `${turn.value}:${pose.value}:${model.plants.size}`
    if (shadowKey !== drawnShadows) renderer.shadowMap.needsUpdate = true
    drawnShadows = shadowKey

    model.plot.setShown((1 - behind.value) * (1 - apart.value) * plotShown.value)
    aimCamera()
    if (opening) {
      placeShutInHouse()
      aimSun()
      ground.setShadow(opening.groundShadow())
    }
    lightRooms()
    renderer.render(scene, camera)
    glow.draw(renderer, scene, camera, glowStrength.value)
    placeLabelsNow()

    // Asked whenever the camera moved since the last frame, snaps included, so a
    // still pointer always lights what it is over.
    const angles = `${turn.value}:${tilt.value}`
    const hasViewMoved = angles !== pickedAt
    pickedAt = angles
    // Behind a plant or in a room the house picks nothing, so a still pointer lights nothing.
    if (hasViewMoved && lastPointer && !press && isWhole() && isAnswering()) {
      const underPointer = pick(lastPointer.x, lastPointer.y)
      if (underPointer.roomId !== lastPicked.roomId || underPointer.plantId !== lastPicked.plantId) {
        lastPicked = underPointer
        point(underPointer)
      }
      showPlotHover({ drawing: underPointer.roomId === null && isOnPlot(lastPointer.x, lastPointer.y) })
    }
    const isReady = isRoomReady()
    if (isReady && !wasRoomReady && lastPointer) pointInRoom(lastPointer.x, lastPointer.y)
    wasRoomReady = isReady
    // Until its rooms are compiled an opening only waits, and asks for no frames.
    const isOpening = opening !== null && isOpeningReady
    pace.drew(now, isMoving)
    isMoving =
      isTurning || isLighting || isPosing || isFocusing || isParting || isPlotArriving || isOpening || isHolding
    if (isMoving) requestFrame()
  }

  function drawLess() {
    if (isLost || !sun.castShadow) return

    stepsDown += 1
    if (stepsDown < DRAWN_SHARES.length) {
      resize(size.x, size.y)
      return
    }

    sun.castShadow = false
    requestFrame()
  }

  // The drawing answers the pointer only while the open house stands in it.
  function isAnswering(): boolean {
    return standing === 'open' && scenery === 'house'
  }

  // The whole house and nothing else: no plant forward, no room open or closing.
  function isWhole(): boolean {
    return focused.kind === 'house' && openRoomId === null
  }

  function cameraAt(by: number, tiltedTo: number): Vector3 {
    const homeAzimuth = Math.atan2(VIEW_DIRECTION.x, VIEW_DIRECTION.z)
    return new Vector3().setFromSphericalCoords(CAMERA_DISTANCE, tiltedTo, homeAzimuth + by)
  }

  // The middle of what is drawn: rooms and outdoor areas, not the plan's empty cells.
  function houseCentre(): Vector3 {
    return unionBox(drawnBoxes).getCenter(new Vector3()).setY(0.7)
  }

  // Labels may stand a little above the house's space (LABEL_HEADROOM_PX, into
  // the title's margin), so the house fills the canvas below the title and its
  // top lines up with the cards beside it.
  function frameHouse() {
    if (!model || size.x === 0 || size.y === 0) return

    pickedAt = ''

    const centre = houseCentre()
    camera.position.copy(centre).add(cameraAt(0, HOME_TILT))
    camera.lookAt(centre)
    camera.updateMatrixWorld()
    const seen = margined(unionOf(drawnBoxes.map((box) => seenBy(box, camera))))
    homeView = viewFor(seen, { width: size.x, height: size.y, leftClear, topClear })
    focusView = frameFocus()
    frameRoom()
    view = viewBetween()
    wasParting = wasParting || openRoomId !== null
    aimCamera()
    aimSun()
  }

  // The anchor room in its strip of the left block, and the distance that puts its
  // neighbours outside the canvas: the test's, or more where the canvas shows
  // more above and below the room than the test's did. Measured with the camera
  // at home, as frameHouse leaves it. It looks at the house's middle throughout:
  // with no perspective, the framing alone moves the picture.
  function frameRoom() {
    const room = anchorRoomId === null ? null : model?.rooms.get(anchorRoomId)
    if (!room) return

    const box = new Box3(
      room.corner.clone().setY(ROOM_FLOOR),
      room.corner
        .clone()
        .add(new Vector3(CELL, 0, CELL))
        .setY(ROOM_TOP),
    )
    const seen = seenBy(box, camera)
    roomView = viewFor(seen, { width: size.x, height: size.y, ...roomFrame(size.x) })
    const heightOf = (point: Vector3) => point.applyMatrix4(camera.matrixWorldInverse).y
    const downPerMetre = heightOf(new Vector3()) - heightOf(new Vector3(1, 0, 1))
    listStep = Math.max(LIST_STEP, (roomView.halfHeight + (seen.maxY - seen.minY) / 2) / downPerMetre)
    stepDown = listStep * downPerMetre
  }

  // Opens a room, or none, standing at the line's anchor with the house whole round it.
  function standIn(roomId: number | null) {
    openRoomId = roomId
    anchorRoomId = roomId
    line = null
    raisedRooms = new Set(roomId === null ? [] : [roomId])
    along.snap(0)
  }

  function isStepping(): boolean {
    return along.value !== along.target
  }

  function placeOf(roomId: number): number {
    const held = line?.get(roomId)
    if (held !== undefined) return held

    return houseOrder.indexOf(roomId) - houseOrder.indexOf(anchorRoomId ?? roomId)
  }

  // From the room open now to another, from wherever the camera is: once the rooms
  // are apart the next one is always one place along, and until then it has its own.
  function stepTo(roomId: number) {
    if (!model || roomId === openRoomId) return

    const direction = houseOrder.indexOf(roomId) > houseOrder.indexOf(openRoomId ?? roomId) ? 1 : -1
    const place = line ? placeOnLine(line, roomId, along.value, direction) : placeOf(roomId)
    if (line) line = inSight(new Map([...line, [roomId, place]]), along.value, place)
    raisedRooms.add(roomId)
    openRoomId = roomId
    // Asks again what is under a still pointer, even for a step that snaps.
    wasRoomReady = false
    moveTo(along, place)
  }

  // The camera has reached the open room, so the line is laid round that one
  // instead. Nothing on screen moves: every room's box and its frame are alike.
  function landStep() {
    const isApart = apart.value === 1 && apart.target === 1
    const isLanded = line?.size === 1 && anchorRoomId === openRoomId
    if (openRoomId === null || !isApart || isStepping() || isLanded) return

    standIn(openRoomId)
    line = new Map([[openRoomId, 0]])
    frameHouse()
  }

  // One after the other, overlapping: opening, the walls rise once the other
  // rooms are clear; leaving, the rooms close once the walls are low. Asked on
  // every frame, so a move turned back half way keeps the same order, and after
  // that frame's steps: one slow frame can finish the first half, and then only
  // this asks for the next. Says whether it started something.
  function turnTheMove(): boolean {
    if (openRoomId === null || !model?.rooms.has(openRoomId)) return false

    if (focused.kind === 'room') {
      if (risen.target === 1 || separation(apart.value) < ROOMS_CLEAR_AT) return false

      moveTo(risen, 1)
      return true
    }
    // A step between two rooms on their own lands first, so the house closes from
    // the rooms' true places.
    if (line && isStepping()) return false

    const isSinking = risen.target === 1
    if (isSinking) moveTo(risen, 0)
    if (apart.target === 0 || (hasWalls() && risen.value > WALLS_LOW_AT)) return isSinking

    line = null
    moveTo(apart, 0)
    return true
  }

  // Every room where `apart` puts it. Once the move is over only the rooms on the
  // line are drawn, and raised walls only while they show.
  function placeRooms() {
    if (!model || opening) return

    const anchor = anchorRoomId === null ? undefined : model.rooms.get(anchorRoomId)
    for (const [roomId, room] of model.rooms) {
      const listed = anchor ? listedCorner(anchor.corner, placeOf(roomId), listStep) : room.corner
      room.group.position.copy(listed).sub(room.corner).multiplyScalar(separation(apart.value))
      const isOnLine = !line || line.has(roomId)
      const isRaised = raisedRooms.has(roomId)
      setDrawn(room.group, isOnLine)
      room.raised.position.copy(room.group.position).setY(-RAISED_TRAVEL * (isRaised ? 1 - risen.value : 1))
      setDrawn(room.raised, isOnLine && isRaised && risen.value > 0)
    }
    isRoomAlone = line?.size === 1
    if (apart.value === 0 && risen.value === 0 && focused.kind !== 'room') standIn(null)
  }

  function hasWalls(): boolean {
    return [...raisedRooms].some((roomId) => (model?.rooms.get(roomId)?.raised.children.length ?? 0) > 0)
  }

  function areWallsUp(): boolean {
    return !hasWalls() || risen.value === 1
  }

  function isRoomComing(): boolean {
    if (focused.kind !== 'room' || !model?.rooms.has(focused.roomId)) return false
    return apart.value < 1 || isStepping() || !areWallsUp()
  }

  // The opened room stands alone with every plant it draws grown in.
  function isRoomReady(): boolean {
    return focused.kind === 'room' && isRoomAlone && areWallsUp() && !isHolding && pose.value === 1
  }

  function leaveOthersOut() {
    if (!line) return
    for (const [roomId, room] of model?.rooms ?? []) if (!line.has(roomId)) setDrawn(room.group, false)
  }

  // Where a plant stands in front of the shrunken house, in the house's space.
  function stagePoint(): Vector3 {
    return heroSpot ?? new Vector3()
  }

  // The middle of the shrunken house's front-right side as seen from home (between
  // the corner furthest right and the one nearest the bottom), with the plant
  // stepped just outside it: the house then stands behind it, up and to the
  // left, its bottom-right part overlapping the plant.
  function findHeroSpot(shrunk: Box3): Vector3 {
    const corners = [
      new Vector3(shrunk.min.x, 0, shrunk.min.z),
      new Vector3(shrunk.min.x, 0, shrunk.max.z),
      new Vector3(shrunk.max.x, 0, shrunk.min.z),
      new Vector3(shrunk.max.x, 0, shrunk.max.z),
    ]
    const onScreen = (corner: Vector3) => corner.clone().applyMatrix4(camera.matrixWorldInverse)
    const right = corners.reduce((best, corner) => (onScreen(corner).x > onScreen(best).x ? corner : best))
    const front = corners.reduce((best, corner) => (onScreen(corner).y < onScreen(best).y ? corner : best))
    const side = right.clone().add(front).multiplyScalar(0.5)
    const middle = new Vector3((shrunk.min.x + shrunk.max.x) / 2, 0, (shrunk.min.z + shrunk.max.z) / 2)
    return side.clone().add(side.clone().sub(middle).setY(0).normalize().multiplyScalar(HERO_STEP_OUT))
  }

  // The house shrunk toward its back corner and, with a plant forward, the
  // plant at full size on its spot, framed in what the details column leaves.
  // Measured with the camera at home, as frameHouse leaves it.
  function frameFocus(): View {
    const house = unionBox(drawnBoxes)
    const shrunk = new Box3(
      house.min.clone().multiplyScalar(HOUSE_BEHIND),
      house.max.clone().multiplyScalar(HOUSE_BEHIND),
    )
    heroSpot = findHeroSpot(shrunk)
    const hero = heroOutlineForward()
    const boxes = hero ? [shrunk, hero] : [shrunk]
    const seen = margined(unionOf(boxes.map((box) => seenBy(box, camera))))
    const room = { width: size.x, height: size.y, leftClear: 0, rightClear: detailsTextWidth(size.x) }
    if (!hero) return viewFor(seen, room)

    // The plant and its words read as one group: the plant this share of the
    // canvas tall, standing against the words and level with them; the house
    // is a pale backdrop behind it and may run off the edges.
    const heroSeen = seenBy(hero, camera)
    const halfHeight = (heroSeen.maxY - heroSeen.minY) / 2 / HERO_SHARE_OF_HEIGHT
    const metresPerPixel = (halfHeight * 2) / size.y
    const heroRightPx = size.x - room.rightClear - HERO_GAP_PX
    return {
      halfHeight,
      centreY: (heroSeen.minY + heroSeen.maxY) / 2,
      centreX: heroSeen.maxX - (heroRightPx - size.x / 2) * metresPerPixel,
    }
  }

  // The plant's outline as it will stand forward: its own outline now, worked
  // back to its natural size and carried to its spot at its hero size, so a
  // plant that droops wide is framed as wide as it is.
  function heroOutlineForward(): Box3 | null {
    const plant = heroPlant()
    if (!plant) return null

    const outline = new Box3().setFromObject(plant.object)
    const at = plant.object.getWorldPosition(new Vector3())
    const scaleNow = plant.object.getWorldScale(new Vector3()).x
    const toForward = plant.heroScale / scaleNow
    const spot = stagePoint()
    return new Box3(
      outline.min.clone().sub(at).multiplyScalar(toForward).add(spot),
      outline.max.clone().sub(at).multiplyScalar(toForward).add(spot),
    )
  }

  // From the whole house to a plant forward or to a room, never to both: one
  // takes the other's place through a fade.
  function viewBetween(): View {
    const share = openRoomId === null ? behind.value : apart.value
    const toward = openRoomId === null ? focusView : { ...roomView, centreY: roomView.centreY - stepDown * along.value }
    return {
      centreX: homeView.centreX + (toward.centreX - homeView.centreX) * share,
      centreY: homeView.centreY + (toward.centreY - homeView.centreY) * share,
      halfHeight: homeView.halfHeight + (toward.halfHeight - homeView.halfHeight) * share,
    }
  }

  function heroPlant() {
    return heroId === null ? null : (model?.plants.get(heroId) ?? null)
  }

  // The plant belongs to its room, inside the house, so its own position and
  // size are worked back through the house's scale.
  function placeForward() {
    if (!model) return

    const houseScale = 1 - (1 - HOUSE_BEHIND) * behind.value
    model.object.scale.setScalar(houseScale)
    const hero = heroPlant()
    if (!hero) return

    const out = forward.value
    hero.object.position.copy(hero.base).multiplyScalar(houseScale).lerp(stagePoint(), out).divideScalar(houseScale)
    hero.object.scale.setScalar(
      (hero.scale * houseScale + (hero.heroScale - hero.scale * houseScale) * out) / houseScale,
    )
  }

  function settleHero() {
    const hero = heroPlant()
    if (!hero) return

    hero.object.position.copy(hero.base)
    hero.object.scale.setScalar(hero.scale)
  }

  // Framed from the home angle, as the paper copy is, so a turned or tilted
  // house may reach the canvas's edge.
  function aimCamera() {
    const centre = houseCentre()
    camera.position.copy(centre).add(cameraAt(turn.value, tilt.value))
    camera.lookAt(centre)
    camera.updateMatrixWorld()
    setCameraView()
    aimSun()
  }

  function setCameraView() {
    const halfWidth = view.halfHeight * (size.x / Math.max(1, size.y))
    camera.left = view.centreX - halfWidth
    camera.right = view.centreX + halfWidth
    camera.top = view.centreY + view.halfHeight
    camera.bottom = view.centreY - view.halfHeight
    camera.updateProjectionMatrix()
  }

  // The sun turns with the view, and its shadow box grows with the house, closes
  // round an opened room and follows the camera to the next, wide enough between
  // them for both. The map keeps the house's size: making another would cost a
  // frame in the middle of the move.
  function aimSun() {
    if (!model) return

    const centre = model.bounds.getCenter(new Vector3())
    const reach = model.bounds.getSize(new Vector3()).setY(0).length() / 2 + SHADOW_MARGIN
    setShadowSize(reach - SHADOW_MARGIN > BIG_HOUSE ? BIG_SHADOW_MAP : SHADOW_MAP)
    const room = anchorRoomId === null ? null : model.rooms.get(anchorRoomId)
    if (!room) {
      aimSunAt(sun, centre, Math.max(reach, reachOfShut(centre)), turn.value)
      return
    }

    const inSun = listedCorner(room.corner, along.value, listStep)
    const roomCentre = inSun.add(new Vector3(CELL / 2, centre.y, CELL / 2))
    const roomReach = (CELL / 2 + listStep * betweenPlaces(along.value)) * Math.SQRT2 + SHADOW_MARGIN
    const reachNow = reach + (roomReach - reach) * apart.value
    aimSunAt(sun, centre.lerp(roomCentre, apart.value), reachNow, turn.value)
  }

  // While it stands among the rooms, the shut house's shadow must fit the sun's box too.
  function reachOfShut(centre: Vector3): number {
    if (!opening || !shut) return 0

    const across = shut.stand.position.clone().sub(centre).setY(0).length()
    return across + SHUT_SHADOW_REACH * shut.stand.scale.x
  }

  function setShadowSize(mapSize: number) {
    if (sun.shadow.mapSize.x === mapSize) return

    sun.shadow.mapSize.set(mapSize, mapSize)
    sun.shadow.map?.dispose()
    sun.shadow.map = null
    renderer.shadowMap.needsUpdate = true
  }

  // Unlit rooms go grey and dark, their lamps out. Two rooms can be part-lit at
  // once: the one coming on and the one going off.
  function lightRooms() {
    if (!model) return

    greying.dim.value = dim.value
    for (const [slot, lit] of [litNow, litBefore].entries()) {
      const room = lit.roomId === null ? null : model.rooms.get(lit.roomId)
      greying.litShares.value[slot] = room ? lit.share.value : 0
      if (room)
        greying.litRooms.value[slot].set(
          room.corner.x - 0.05,
          room.corner.z - 0.05,
          room.corner.x + CELL + 0.05,
          room.corner.z + CELL + 0.05,
        )
    }
    // Behind a plant everything greys and fades into the paper; a
    // plant brought forward keeps its colour, within its own outline.
    greying.wash.value = behind.value
    if (behind.value > 0) {
      const hero = heroPlant()
      const outline = hero ? new Box3().setFromObject(hero.object) : null
      greying.litShares.value[0] = outline ? forward.value : 0
      greying.litShares.value[1] = 0
      if (outline)
        greying.litRooms.value[0].set(
          outline.min.x - HERO_COLOUR_SPILL,
          outline.min.z - HERO_COLOUR_SPILL,
          outline.max.x + HERO_COLOUR_SPILL,
          outline.max.z + HERO_COLOUR_SPILL,
        )
    }
    for (const [index, [roomId, room]] of [...model.rooms].entries()) {
      const isLeftOut = line !== null && !line.has(roomId)
      const lit = isLeftOut ? 0 : (roomLight.get(roomId)?.value ?? 1) * (opening?.roomShare(index) ?? 1)
      for (const lamp of room.lamps) lamp.light.intensity = lamp.full * lit
      room.shade.emissiveIntensity = SHADE_DIM + (SHADE_LIT - SHADE_DIM) * lit
    }
    // The glow jumps to what is newly lit at once and fades only when nothing is.
    // A lit plant that is not drawn has none, rather than what glowed before it.
    const glowing = glowingObject(model)
    if (glowing) glow.setGlowing(glowing)
    else if (glowPlantId !== null || glowStrength.value < 0.01) glow.setGlowing(null)
  }

  function glowingObject(built: HouseModel): Object3D | undefined {
    if (glowPlantId !== null) return built.plants.get(glowPlantId)?.object
    return litNow.roomId === null ? undefined : built.rooms.get(litNow.roomId)?.group
  }

  function onScreen(point: Vector3): { x: number; y: number } {
    const projected = point.clone().project(camera)
    return { x: ((projected.x + 1) / 2) * size.x, y: ((1 - projected.y) / 2) * size.y }
  }

  // `plant` is the plant's own point: whether the plant is in view decides, not
  // where its stacked or slid label landed. A focused label is always in view.
  function write(element: HTMLElement, x: number, y: number, plant = { x, y }, bounds = houseBounds()) {
    const transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`
    if (written.get(element) !== transform) {
      element.style.transform = transform
      written.set(element, transform)
    }
    element.dataset.placed = ''
    element.toggleAttribute('data-off-canvas', isOffCanvas(plant.x, plant.y, bounds))
  }

  // The cards and the title cover part of the whole house's canvas.
  function houseBounds(): LabelBounds {
    return { leftClear, top: topClear - LABEL_HEADROOM_PX, width: size.x, height: size.y }
  }

  // Beside an opened room the rail's strip and the details are kept clear.
  function roomBounds(): LabelBounds {
    return { leftClear: RAIL_PX, top: 0, width: leftBlockWidth(size.x) - TAG_GAP_PX, height: size.y }
  }

  // The ring round a pot that needs care is a little wider than the pot as drawn.
  function ringWidthFor(scale: number): number {
    const metresPerPixel = (view.halfHeight * 2) / Math.max(1, size.y)
    return Math.max(MIN_RING_PX, Math.round((POT_RADIUS * 2 * RING_SPREAD * scale) / metresPerPixel))
  }

  // A stacked callout sits above its plant: --lift stretches its stem down to
  // the leaves, and --to-base puts the ring at the pot's foot, both measured
  // from where the label ends up.
  function placePlantLabel(
    element: HTMLElement,
    x: number,
    y: number,
    plant: { x: number; top: number; base: number; ringWidth: number },
    bounds: LabelBounds,
  ) {
    const isFocused = element.matches(':focus-within')
    const shownY = isFocused ? Math.min(size.y, Math.max(topClear + FOCUSED_TOP, y)) : y
    element.style.setProperty('--ring-width', `${plant.ringWidth}px`)
    element.style.setProperty('--lift', `${Math.round(plant.top - shownY)}px`)
    element.style.setProperty('--to-base', `${Math.round(plant.base - shownY)}px`)
    element.style.setProperty('--to-plant', `${Math.round(plant.x - x)}px`)
    write(element, x, shownY, isFocused ? { x, y: shownY } : { x: plant.x, y: plant.top }, bounds)
  }

  // A label slides sideways to stay inside its bounds; its stem and ring stay
  // on the plant (--to-plant). A focused one also stays below the top, so
  // keyboard focus is never on something out of sight.
  function clampAcross(element: HTMLElement, x: number, bounds: LabelBounds): number {
    const half = (labelWidths.get(element) ?? 0) / 2
    return Math.min(bounds.width - half, Math.max(bounds.leftClear + half, x))
  }

  // A point in the house as it is built, where its room stands now.
  function inRoom(point: Vector3, roomId: number): Vector3 {
    const room = model?.rooms.get(roomId)
    return room ? room.group.localToWorld(point.clone()) : point
  }

  // Writes where every label belongs, as the frame is drawn. React never hears.
  function placeLabelsNow() {
    if (!model) return

    if (plotElement) {
      const at = onScreen(model.plot.centre)
      write(plotElement, at.x, at.y)
    }

    for (const [roomId, element] of labels.rooms) {
      const room = model.rooms.get(roomId)
      if (!room) continue

      const at = onScreen(inRoom(room.corner.clone().add(ROOM_LABEL_AT), roomId))
      write(element, at.x, at.y)
      element.toggleAttribute('data-lit', roomId === litNow.roomId && dim.target === 1)
    }
    placeOverPlants(model, labels.plants, houseBounds(), CALLOUT_RISE)
    // Tags come last, over a room that is ready, and stay once they have. With
    // more than MOST_TAGS only one shows, which has nothing to move up off. A
    // tag fading out after its plant has gone is not counted.
    const isReady = isRoomReady()
    const { plants } = model
    const tags = new Map(
      [...labels.tags].filter(
        ([plantId, element]) => plants.has(plantId) && (isReady || element.dataset.placed !== undefined),
      ),
    )
    placeOverPlants(model, tags, roomBounds(), tags.size > MOST_TAGS ? 0 : TAG_RISE)
  }

  // rise: how far a label moves up off one it would cover.
  function placeOverPlants(built: HouseModel, elements: Map<number, HTMLElement>, bounds: LabelBounds, rise: number) {
    const points = []
    const tops = new Map<number, { x: number; top: number; base: number; ringWidth: number }>()
    for (const [plantId, element] of elements) {
      const plant = built.plants.get(plantId)
      if (!plant) continue

      const at = onScreen(inRoom(plant.top, plant.roomId))
      const base = onScreen(inRoom(plant.base, plant.roomId)).y
      tops.set(plantId, { x: at.x, top: at.y, base, ringWidth: ringWidthFor(plant.scale) })
      element.toggleAttribute(
        'data-dimmed',
        litNow.roomId !== null && dim.target === 1 && plant.roomId !== litNow.roomId,
      )
      const inView = !isOffCanvas(at.x, at.y, bounds)
      const across = inView || element.matches(':focus-within') ? clampAcross(element, at.x, bounds) : at.x
      points.push({ id: plantId, x: across, y: at.y, width: labelWidths.get(element) ?? 0 })
    }
    const stacked = stackCallouts(points, rise)
    const order = paintOrder(stacked)
    for (const point of points) {
      const element = elements.get(point.id)
      const plant = tops.get(point.id)
      if (!element || !plant) continue

      element.style.setProperty('--paint-order', `${order.get(point.id) ?? 0}`)
      placePlantLabel(element, point.x, stacked.get(point.id) ?? point.y, plant, bounds)
    }
  }

  function pick(clientX: number, clientY: number): PointedAt {
    if (!model) return { roomId: null, plantId: null }

    const bounds = canvas.getBoundingClientRect()
    const pointer = new Vector2(
      ((clientX - bounds.left) / bounds.width) * 2 - 1,
      -((clientY - bounds.top) / bounds.height) * 2 + 1,
    )
    raycaster.setFromCamera(pointer, camera)
    const plantObjects = [...model.plants.values()].map((plant) => plant.object)
    const hit = raycaster.intersectObjects(plantObjects, true)[0]
    const plantId = hit ? idOf(hit.object, 'plantId') : nearestPlant(clientX - bounds.left, clientY - bounds.top)
    if (plantId !== null) return { roomId: model.plants.get(plantId)?.roomId ?? null, plantId }

    const roomGroups = [...model.rooms.values()].map((room) => room.group)
    const roomHit = raycaster.intersectObjects(roomGroups, true)[0]
    const hitRoomId = roomHit ? idOf(roomHit.object, 'roomId') : null
    if (hitRoomId !== null) return { roomId: hitRoomId, plantId: null }

    const floorPoint = raycaster.ray.intersectPlane(FLOOR, new Vector3())
    if (!floorPoint) return { roomId: null, plantId: null }

    for (const [roomId, room] of model.rooms) {
      if (isRoomAlone && roomId !== openRoomId) continue

      const isInside =
        floorPoint.x >= room.corner.x &&
        floorPoint.x < room.corner.x + CELL &&
        floorPoint.z >= room.corner.z &&
        floorPoint.z < room.corner.z + CELL
      if (isInside) return { roomId, plantId: null }
    }
    return { roomId: null, plantId: null }
  }

  // Plants are small on screen, so a pointer that misses the leaves still finds
  // the nearest plant within reach of the line from its pot to its top.
  function nearestPlant(x: number, y: number): number | null {
    if (!model) return null

    let nearest: number | null = null
    let nearestGap = PLANT_REACH
    for (const [plantId, plant] of model.plants) {
      if (isRoomAlone && plant.roomId !== openRoomId) continue

      const top = onScreen(inRoom(plant.top, plant.roomId))
      const base = onScreen(inRoom(plant.base, plant.roomId))
      const along = Math.min(1, Math.max(0, (y - top.y) / Math.max(1, base.y - top.y)))
      const gap = Math.hypot(x - (top.x + (base.x - top.x) * along), y - (top.y + (base.y - top.y) * along))
      if (gap < nearestGap) {
        nearestGap = gap
        nearest = plantId
      }
    }
    return nearest
  }

  function point(next: PointedAt) {
    if (next.roomId === pointed.roomId && next.plantId === pointed.plantId) return

    pointed = next
    setCursor()
    options.onPoint(next)
    requestFrame()
  }

  function setCursor() {
    const isOnNothing = pointed.roomId === null && pointed.plantId === null
    canvas.style.cursor = isOnNothing && !plotHover.drawing ? '' : 'pointer'
  }

  // Only the plants of an opened room answer, and no room is pointed at.
  function pointInRoom(clientX: number, clientY: number) {
    point({ roomId: null, plantId: pick(clientX, clientY).plantId })
  }

  // The plot answers the pointer like a room: by the cell it covers on the floor.
  function isOnPlot(clientX: number, clientY: number): boolean {
    if (!model) return false

    const bounds = canvas.getBoundingClientRect()
    raycaster.setFromCamera(
      new Vector2(((clientX - bounds.left) / bounds.width) * 2 - 1, -((clientY - bounds.top) / bounds.height) * 2 + 1),
      camera,
    )
    const floorPoint = raycaster.ray.intersectPlane(FLOOR, new Vector3())
    if (!floorPoint) return false

    const { column, row } = model.plot
    return Math.floor(floorPoint.x / CELL) === column && Math.floor(floorPoint.z / CELL) === row
  }

  function showPlotHover(next: { button?: boolean; drawing?: boolean }) {
    const wasHovered = plotHover.button || plotHover.drawing
    Object.assign(plotHover, next)
    setCursor()
    const isHovered = plotHover.button || plotHover.drawing
    if (!model || isHovered === wasHovered) return

    model.plot.setHovered(isHovered)
    requestFrame()
  }

  function reportView() {
    const limits = isAtLimit(turn.target)
    const tiltLimits = isAtTiltLimit(tilt.target)
    const isMoved = Math.abs(turn.target) > 0.01 || Math.abs(tilt.target - HOME_TILT) > 0.01
    const next = {
      turned: isMoved,
      atLeft: limits.left,
      atRight: limits.right,
      atAbove: tiltLimits.above,
      atLevel: tiltLimits.level,
    }
    const key = JSON.stringify(next)
    if (key === reportedView) return

    reportedView = key
    options.onView(next)
  }

  // A press while the house is opening only ends the opening: it is dropped here,
  // so its release opens nothing under it.
  function onPointerDown(event: PointerEvent) {
    if (event.button !== 0 || !isAnswering()) return

    press = { x: event.clientX, y: event.clientY, turn: turn.value, tilt: tilt.value, isDrag: false }
    canvas.setPointerCapture?.(event.pointerId)
  }

  function onPointerMove(event: PointerEvent) {
    if (!isAnswering()) return

    if (press && event.buttons === 0) press = null
    if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) >= CLICK_SLOP) press.isDrag = true
    // Behind a plant a press is only a click to go back: a drag neither turns
    // the house nor counts as one, and nothing is picked.
    if (focused.kind === 'plant') {
      lastPointer = { x: event.clientX, y: event.clientY }
      canvas.style.cursor = 'pointer'
      return
    }
    // An opened room is not turned and lights nothing; only its plants answer.
    if (!isWhole()) {
      lastPointer = { x: event.clientX, y: event.clientY }
      if (isRoomAlone) pointInRoom(event.clientX, event.clientY)
      else canvas.style.cursor = ''
      return
    }
    if (press) {
      if (press.isDrag) {
        turn.snap(clampTurn(press.turn - (event.clientX - press.x) * HAND.turnRadiansPerPixel))
        tilt.snap(clampTilt(press.tilt - (event.clientY - press.y) * HAND.tiltRadiansPerPixel))
        reportView()
        requestFrame()
        return
      }
    }
    lastPointer = { x: event.clientX, y: event.clientY }
    lastPicked = pick(event.clientX, event.clientY)
    point(lastPicked)
    showPlotHover({ drawing: lastPicked.roomId === null && isOnPlot(event.clientX, event.clientY) })
  }

  function onPointerUp(event: PointerEvent) {
    const wasClick = press && !press.isDrag
    const wasDrag = press?.isDrag
    press = null
    canvas.releasePointerCapture?.(event.pointerId)
    if (!isAnswering()) return

    // A drag picks nothing while it turns the house, so its release asks what
    // is under the pointer; with a plant forward or a room open nothing is lit.
    if (wasDrag && isWhole()) {
      lastPointer = { x: event.clientX, y: event.clientY }
      lastPicked = pick(event.clientX, event.clientY)
      point(lastPicked)
      showPlotHover({ drawing: lastPicked.roomId === null && isOnPlot(event.clientX, event.clientY) })
    }
    if (!wasClick) return
    if (focused.kind === 'plant') {
      options.onChooseBack()
      return
    }

    // While the rooms move there is nothing to choose, and round an opened room
    // nothing but its plants.
    if (!isWhole() && !isRoomAlone) return

    const chosen = pick(event.clientX, event.clientY)
    if (chosen.plantId !== null) options.onChoosePlant(chosen.plantId)
    else if (isRoomAlone) return
    else if (chosen.roomId !== null) options.onChooseRoom(chosen.roomId)
    else if (isOnPlot(event.clientX, event.clientY)) options.onChoosePlot()
  }

  function onPressLost() {
    press = null
  }

  // Whatever was pointed at before the pointer left (for a label, say) is
  // forgotten, so its first move back over the drawing is always reported.
  function onPointerEnter() {
    pointed = UNKNOWN
  }

  // Onto a label is still over the house: the room stays lit, and only the
  // plant under the pointer is let go. Off the house's area clears both.
  function onPointerLeave(event: PointerEvent) {
    lastPointer = null
    if (press) return

    const isOntoLabel =
      event.relatedTarget instanceof Node && Boolean(canvas.parentElement?.contains(event.relatedTarget))
    if (isOntoLabel) {
      canvas.style.cursor = ''
      pointed = { ...pointed, plantId: null }
      showPlotHover({ drawing: false })
      requestFrame()
      return
    }
    point({ roomId: null, plantId: null })
    showPlotHover({ drawing: false })
  }

  function dropModel() {
    if (!model) return

    glow.setGlowing(null)
    scene.remove(model.object)
    model.dispose()
    model = null
  }

  function setModel(rooms: HouseRoom[]) {
    houseOrder = rooms.map(({ id }) => id)
    dropModel()
    model = buildHouse(rooms)
    model.object.updateMatrixWorld(true)
    drawnBoxes = [
      ...[...model.rooms.values()].map((room) => new Box3().setFromObject(room.group)),
      new Box3().setFromObject(model.plot.object),
    ]
    model.plot.setHovered(plotHover.button || plotHover.drawing)
    greying.applyToMaterials(model.materials)
    forgetGoneRooms(model)
    scene.add(model.object)
    isRoomAlone = false
    isHolding = false
    wasRoomReady = false
    standAsAsked()
    renderer.shadowMap.needsUpdate = true
    requestFrame()
  }

  // What is asked for, at once: for a house not yet seen, or faded out. A room
  // that has gone leaves the whole house.
  function standAsAsked() {
    if (focused.kind === 'room' && !model?.rooms.has(focused.roomId)) focused = { kind: 'house' }
    settleHero()
    heroId = focused.kind === 'plant' ? focused.plantId : null
    standIn(focused.kind === 'room' ? focused.roomId : null)
    for (const tween of [behind, forward]) tween.snap(heroId === null ? 0 : 1)
    for (const tween of [apart, risen]) tween.snap(openRoomId === null ? 0 : 1)
    if (focused.kind !== 'house') {
      turn.snap(0)
      tilt.snap(HOME_TILT)
      reportView()
    }
    frameHouse()
    // A snap moves no tween, so the next frame places everything regardless.
    wasFocusing = true
    wasParting = true
  }

  // A new plan can drop the lit room or add rooms: the light follows what is
  // there, and a new room's lamps match the rest of the house.
  function forgetGoneRooms(built: HouseModel) {
    for (const lit of [litNow, litBefore]) {
      if (lit.roomId === null || built.rooms.has(lit.roomId)) continue

      lit.roomId = null
      lit.share.snap(0)
    }
    if (litNow.roomId === null) {
      dim.snap(0)
      glowStrength.snap(0)
      for (const tween of roomLight.values()) tween.snap(1)
    }
    for (const id of roomLight.keys()) if (!built.rooms.has(id)) roomLight.delete(id)
    for (const id of built.rooms.keys()) {
      if (roomLight.has(id)) continue

      const isDark = litNow.roomId !== null && dim.target === 1 && id !== litNow.roomId
      roomLight.set(id, createTween(isDark ? 0 : 1))
    }
  }

  // What the canvas should hold: the shut house until an opening begins, and
  // nothing for it until the page has a place for it.
  function wantedScenery(): Scenery {
    if (standing === 'loading') return 'nothing'
    if (standing === 'open') return 'house'
    if (standing === 'opening' && (hasOpened || isReduced || !shutSlot)) return 'house'
    return shutSlot ? 'shut' : 'nothing'
  }

  function arrange() {
    if (fadeTimer || opening) return

    const wanted = wantedScenery()
    if (wanted === 'house' && latestRooms.length === 0) return

    const isLampRight = wanted !== 'shut' || isShutLit === (standing !== 'shut-unlit')
    if (wanted === scenery && isLampRight) {
      if (isVisible) requestFrame()
      return
    }
    swap()
  }

  // One thing takes another's place on the canvas through a fade. Whatever
  // changes while it fades out waits, and what is wanted at the end is what
  // is drawn, so a change undone within the fade still ends on the right house.
  function swap() {
    if (!isVisible) {
      setScenery()
      return
    }

    canvas.style.opacity = '0'
    fadeTimer = setTimeout(() => {
      fadeTimer = null
      isVisible = false
      setScenery()
    }, DURATION.large * 1000)
  }

  function setScenery() {
    const wanted = wantedScenery()
    scenery = wanted === 'house' && latestRooms.length === 0 ? 'nothing' : wanted
    if (scenery === 'house') {
      hideShut()
      setModel(latestRooms)
    } else dropModel()
    if (scenery === 'shut') {
      focused = { kind: 'house' }
      heroId = null
      standIn(null)
      standShut()
    }
    if (scenery === 'nothing') hideShut()
    if (scenery === 'nothing') reported = 'nothing'
    requestFrame()
  }

  // The shut house is seen from home, so a turned view is put back unseen.
  function standShut() {
    shut ??= createShutHouse()
    isShutLit = standing !== 'shut-unlit'
    shut.setLit(isShutLit)
    drawnSlot = shutSlot
    shut.stand.position.set(0, 0, 0)
    shut.stand.scale.setScalar(1)
    ground.mesh.position.y = 0
    scene.add(shut.stand)
    turn.snap(0)
    tilt.snap(HOME_TILT)
    reportView()
  }

  function hideShut() {
    if (shut) scene.remove(shut.stand)
    ground.mesh.position.y = HOUSE_GROUND
  }

  // The shut house stands fully in before it lifts.
  function openWhenSeen() {
    if (liftTimer || latestRooms.length === 0) return

    const seenFor = performance.now() - visibleSince
    liftTimer = setTimeout(
      () => {
        liftTimer = null
        beginOpening()
      },
      Math.max(0, DURATION.large * 1000 - seenFor),
    )
  }

  // The rooms go in unseen beside the shut house, and everything the opening
  // draws is compiled while it still stands, so the rooms don't stutter in.
  function beginOpening() {
    if (!shut || standing !== 'opening') return

    scenery = 'house'
    ground.mesh.position.y = HOUSE_GROUND
    plotShown.snap(0)
    setModel(latestRooms)
    if (!model) return

    const ready = [renderer.compileAsync(scene, camera)]
    const next = createOpening(
      shut.object,
      [...model.rooms.values()].map((room) => room.group),
    )
    opening = next
    next.halfShow()
    ready.push(renderer.compileAsync(scene, camera))
    next.pose(0)
    isOpeningReady = false
    openingSince = null
    Promise.all(ready).then(() => {
      if (opening !== next) return

      isOpeningReady = true
      requestFrame()
    })
  }

  // Also how an opening ends by itself, and how one with no motion does: its
  // rooms have already faded in.
  function finishOpening() {
    if (standing !== 'opening' || hasOpened || latestRooms.length === 0) return

    hasOpened = true
    const wasOpening = opening !== null
    leaveOpening()
    if (wasOpening) {
      if (isReduced) plotShown.snap(1)
      else plotShown.to(1, DURATION.large)
    } else if (scenery !== 'house' || fadeTimer) {
      if (fadeTimer) clearTimeout(fadeTimer)
      fadeTimer = null
      setScenery()
    }
    renderer.shadowMap.needsUpdate = true
    requestFrame()
    options.onOpened()
  }

  function dropOpening() {
    opening?.dispose()
    opening = null
    ground.setShadow(1)
    openingSince = null
    isOpeningReady = false
  }

  // The house is no longer to open at all, so nothing is reported.
  function leaveOpening() {
    if (liftTimer) clearTimeout(liftTimer)
    liftTimer = null
    if (!opening) return

    dropOpening()
    hideShut()
  }

  function stand(next: HouseStanding) {
    if (next === standing) return

    if (next === 'open') finishOpening()
    else leaveOpening()
    standing = next
    hasOpened = false
    arrange()
  }

  // A new place on the same canvas (its words arriving beside it) is taken
  // through a fade; on a resized one it only follows the page.
  function placeShut(slot: Slot) {
    const canvasSize = `${canvas.clientWidth}:${canvas.clientHeight}`
    const isSameCanvas = canvasSize === measuredOn
    const hasMoved = !shutSlot || slot.left !== shutSlot.left || slot.top !== shutSlot.top
    shutSlot = slot
    measuredOn = canvasSize
    if (opening || fadeTimer) return
    if (scenery === 'shut' && isVisible && isSameCanvas && hasMoved) {
      swap()
      return
    }

    drawnSlot = slot
    arrange()
  }

  // Other rooms while an opening still waits to start are simply the ones it
  // opens on; once it is moving it ends first.
  function replan() {
    if (opening && openingSince === null) {
      dropOpening()
      beginOpening()
      return
    }

    finishOpening()
    swap()
  }

  function show(rooms: HouseRoom[]) {
    latestRooms = rooms
    if (rooms.length === 0 || fadeTimer) return

    if (scenery !== 'house' || !model) {
      arrange()
      return
    }

    if (!model.fits(rooms)) {
      replan()
      return
    }

    isHolding = isRoomComing()
    if (isHolding) {
      requestFrame()
      return
    }
    if (model.update(rooms) !== 'postures') return

    // The glow marks only what was in the lit room when it was set.
    glow.setGlowing(null)
    renderer.shadowMap.needsUpdate = true
    pose.snap(0)
    if (isReduced) pose.snap(1)
    else pose.to(1, DURATION.expressive)
    requestFrame()
  }

  // setSize clears the canvas, so the house is drawn again at once rather than
  // on the next frame, which would paint the cleared canvas first.
  function resize(width: number, height: number) {
    const hasChanged = width !== size.x || height !== size.y
    if (openingSince !== null && hasChanged) finishOpening()
    size.set(width, height)
    if (width === 0 || height === 0) return

    pace.forget()
    const share = DRAWN_SHARES[Math.min(stepsDown, DRAWN_SHARES.length - 1)]
    const pixelRatio = Math.min(window.devicePixelRatio, MOST_PIXELS) * share
    if (renderer.getPixelRatio() !== pixelRatio) renderer.setPixelRatio(pixelRatio)
    renderer.setSize(width, height, false)
    glow.resize(renderer)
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
    pace.forget()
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
  canvas.addEventListener('pointerdown', onPointerDown)
  canvas.addEventListener('pointermove', onPointerMove)
  canvas.addEventListener('pointerup', onPointerUp)
  canvas.addEventListener('pointerleave', onPointerLeave)
  canvas.addEventListener('pointerenter', onPointerEnter)
  canvas.addEventListener('pointercancel', onPressLost)
  canvas.addEventListener('lostpointercapture', onPressLost)

  function moveTo(tween: Tween, target: number) {
    if (isReduced) tween.snap(target)
    else tween.to(target, DURATION.expressive)
    reportView()
    requestFrame()
  }

  return {
    show,
    stand,
    placeShut,
    finishOpening,
    clearLeft: (pixels) => {
      leftClear = pixels
      frameHouse()
      requestFrame()
    },
    clearTop: (pixels) => {
      topClear = pixels
      frameHouse()
      requestFrame()
    },
    light: (roomId) => {
      if (roomId !== pointed.roomId) pointed = UNKNOWN
      if (roomId === litNow.roomId && dim.target === (roomId === null ? 0 : 1)) return

      // Leaving the house only brings the dim down; the room that was lit stays
      // lit underneath, so it never flashes darker on the way out.
      if (roomId !== null) glowPlantId = null
      if (roomId !== litNow.roomId && roomId !== null) {
        if (litNow.share.value >= litBefore.share.value) {
          litBefore.roomId = litNow.roomId
          litBefore.share.snap(litNow.share.value)
        }
        litBefore.share.to(0, DURATION.large)
        litNow.roomId = roomId
        // With nothing dimmed yet it is as bright as it gets: starting dark would flash.
        litNow.share.snap(dim.value < 0.01 ? 1 : 0)
        litNow.share.to(1, DURATION.large)
      }
      // As in the paper copy, the house dims more slowly than a room lights, so
      // crossing it reads calm.
      dim.to(roomId === null ? 0 : 1, DURATION.expressive)
      glowStrength.to(roomId === null ? 0 : 1, DURATION.large)
      for (const id of model?.rooms.keys() ?? []) {
        const tween = roomLight.get(id) ?? createTween(1)
        roomLight.set(id, tween)
        tween.to(roomId === null || id === roomId ? 1 : 0, DURATION.large)
      }
      requestFrame()
    },
    lightPlant: (plantId) => {
      if (plantId === null && glowPlantId === null) return

      if (plantId !== null) glowPlantId = plantId
      glowStrength.to(plantId === null ? 0 : 1, DURATION.quick)
      requestFrame()
    },
    turnBy: (direction) => moveTo(turn, clampTurn(turn.target + direction * TURN_STEP)),
    tiltBy: (direction) => moveTo(tilt, clampTilt(tilt.target + direction * TILT_STEP)),
    resetView: () => {
      moveTo(turn, 0)
      moveTo(tilt, HOME_TILT)
    },
    setReducedMotion: (next) => {
      isReduced = next
      if (isReduced) finishOpening()
    },
    placeLabels: (next) => {
      labels = next
      labelWidths.clear()
      for (const element of [...next.plants.values(), ...next.tags.values()])
        labelWidths.set(
          element,
          element.lastElementChild instanceof HTMLElement ? element.lastElementChild.offsetWidth : 0,
        )
      requestFrame()
    },
    focus: (next) => {
      if (isSameFocus(next, focused)) return

      const before = focused
      focused = next
      arrivedRoomId = null
      if (next.kind !== 'house') {
        isAway = true
        point({ roomId: null, plantId: null })
      }
      // The fade under way ends on what is asked for now.
      if (fadeTimer) return
      // Nothing has been seen yet, so there is no move to make.
      if (!isVisible) {
        if (model) standAsAsked()
        requestFrame()
        return
      }
      // No move joins a room to a plant.
      const isRoomLeft = openRoomId !== null && next.kind === 'plant'
      if (model && (isRoomLeft || (next.kind === 'room' && (before.kind === 'plant' || heroId !== null)))) {
        swap()
        return
      }

      const nextHero = next.kind === 'plant' ? next.plantId : null
      // A plant taking another's place in front sends the other straight home;
      // one going back with nothing in its place eases home.
      if (heroId !== null && nextHero !== null && nextHero !== heroId) {
        settleHero()
        forward.snap(0)
      }
      if (nextHero !== null) heroId = nextHero
      if (next.kind === 'room' && openRoomId === null) standIn(next.roomId)
      else if (next.kind === 'room') stepTo(next.roomId)
      if (next.kind !== 'house') {
        moveTo(turn, 0)
        moveTo(tilt, HOME_TILT)
      }
      frameHouse()
      moveTo(behind, next.kind === 'plant' ? 1 : 0)
      moveTo(forward, next.kind === 'plant' ? 1 : 0)
      if (next.kind === 'room') moveTo(apart, 1)
      // A snap moves no tween, so the next frame places the house regardless.
      wasFocusing = true
      wasParting = true
      requestFrame()
    },
    placePlot: (element) => {
      plotElement = element
      requestFrame()
    },
    hoverPlot: (isHovered) => showPlotHover({ button: isHovered }),
    destroy: () => {
      pace.forget()
      if (frame !== null) cancelAnimationFrame(frame)
      if (fadeTimer) clearTimeout(fadeTimer)
      observer.disconnect()
      pixelRatioQuery?.removeEventListener('change', onPixelRatio)
      document.removeEventListener('visibilitychange', onVisibility)
      canvas.removeEventListener('webglcontextlost', onLost)
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerup', onPointerUp)
      canvas.removeEventListener('pointerleave', onPointerLeave)
      canvas.removeEventListener('pointerenter', onPointerEnter)
      canvas.removeEventListener('pointercancel', onPressLost)
      canvas.removeEventListener('lostpointercapture', onPressLost)
      leaveOpening()
      dropModel()
      shut?.dispose()
      glow.dispose()
      ground.dispose()
      sun.shadow.map?.dispose()
      renderer.dispose()
    },
  }
}

function isSameRoom(view: FocusView, roomId: number): boolean {
  return view.kind === 'room' && view.roomId === roomId
}

function isSameFocus(first: FocusView, second: FocusView): boolean {
  if (first.kind === 'room') return isSameRoom(second, first.roomId)
  if (first.kind === 'plant') return second.kind === 'plant' && second.plantId === first.plantId

  return second.kind === 'house'
}

function idOf(object: Object3D, key: 'plantId' | 'roomId'): number | null {
  for (let node: Object3D | null = object; node; node = node.parent) {
    if (typeof node.userData[key] === 'number') return node.userData[key]
  }
  return null
}

// A box's corners in the camera's own units: where they fall across and up the view.
function seenBy(bounds: Box3, camera: OrthographicCamera): Extent {
  const extent = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity }
  for (const cornerX of [bounds.min.x, bounds.max.x]) {
    for (const cornerY of [bounds.min.y, bounds.max.y]) {
      for (const cornerZ of [bounds.min.z, bounds.max.z]) {
        const corner = new Vector3(cornerX, cornerY, cornerZ).applyMatrix4(camera.matrixWorldInverse)
        extent.minX = Math.min(extent.minX, corner.x)
        extent.maxX = Math.max(extent.maxX, corner.x)
        extent.minY = Math.min(extent.minY, corner.y)
        extent.maxY = Math.max(extent.maxY, corner.y)
      }
    }
  }
  return extent
}

function unionBox(boxes: Box3[]): Box3 {
  return boxes.reduce((all, box) => all.union(box), new Box3())
}

function unionOf(extents: Extent[]): Extent {
  return {
    minX: Math.min(...extents.map((extent) => extent.minX)),
    maxX: Math.max(...extents.map((extent) => extent.maxX)),
    minY: Math.min(...extents.map((extent) => extent.minY)),
    maxY: Math.max(...extents.map((extent) => extent.maxY)),
  }
}

function margined(extent: Extent): Extent {
  const growX = ((extent.maxX - extent.minX) * (FRAME_MARGIN - 1)) / 2
  const growY = ((extent.maxY - extent.minY) * (FRAME_MARGIN - 1)) / 2
  return { minX: extent.minX - growX, maxX: extent.maxX + growX, minY: extent.minY - growY, maxY: extent.maxY + growY }
}
