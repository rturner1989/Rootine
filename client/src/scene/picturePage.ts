import { NoToneMapping, OrthographicCamera, PCFShadowMap, Scene, Vector3, WebGLRenderer } from 'three'
import { healthStateSchema } from '../types/plant'
import { personalitySchema } from '../types/species'
import { ROOM_PICTURE_PX, roomPictureName } from '../utils/house/roomPictures'
import { ROOM_KINDS } from '../utils/house/rooms'
import { SHUT_PICTURE_PX, SHUT_PICTURES } from '../utils/house/shutPictures'
import { PLANT_LOOKS, type PlantLook, pictureName } from '../utils/plant/pictures'
import { buildHouse } from './house/builder'
import { CELL } from './house/plan'
import { createShutHouse, SHUT_FRAME, SHUT_SHADOW_REACH } from './house/shut'
import { aimSunAt, castShadows, createGround, createSunnyLight, VIEW_DIRECTION } from './light'
import { createPlantMaterials } from './materials'
import { postureFor } from './plant/posture'
import { createPlant, type PlantModel } from './plant/shapes'

// Development only: draws every plant picture for looking over, and hands
// them to scripts/plant/render-pictures.mjs, which saves them.

// Saved at 360 by 420; tiles draw them at 90 by 105.
const WIDTH = 180
const HEIGHT = 210
const PIXEL_RATIO = 2
const QUALITY = 0.9

// One frame, in metres, holds every plant, so a
// droop shows as a droop rather than being zoomed away. It puts the pot's base
// 80% of the way down, where the prototype places a plant's marks.
const FRAME_HALF_WIDTH = 0.9
const LOOK_AT = new Vector3(0, 0.68, 0)
const PLANT_SIZE = { height: 1, hang: 0.2 }

const search = new URLSearchParams(window.location.search)
const view = search.get('view')
const shownWidth = Number(search.get('width')) || WIDTH / 2

const renderer = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
renderer.setPixelRatio(PIXEL_RATIO)
renderer.setSize(WIDTH, HEIGHT)
renderer.toneMapping = NoToneMapping

const scene = new Scene()
const { sky, sun } = createSunnyLight()
scene.add(sky, sun)

const halfHeight = FRAME_HALF_WIDTH * (HEIGHT / WIDTH)
const camera = new OrthographicCamera(-FRAME_HALF_WIDTH, FRAME_HALF_WIDTH, halfHeight, -halfHeight, 0.1, 200)
camera.position.copy(LOOK_AT).add(VIEW_DIRECTION)
camera.lookAt(LOOK_AT)

const { materials } = createPlantMaterials()

function touchesEdge(): boolean {
  const context = renderer.getContext()
  const width = context.drawingBufferWidth
  const height = context.drawingBufferHeight
  const pixels = new Uint8Array(width * height * 4)
  context.readPixels(0, 0, width, height, context.RGBA, context.UNSIGNED_BYTE, pixels)
  const isPainted = (column: number, row: number) => pixels[(row * width + column) * 4 + 3] > 0
  for (let column = 0; column < width; column++) {
    if (isPainted(column, 0) || isPainted(column, height - 1)) return true
  }
  for (let row = 0; row < height; row++) {
    if (isPainted(0, row) || isPainted(width - 1, row)) return true
  }
  return false
}

type Picture = { name: string; picture: string; touches: boolean }

function draw(plant: PlantModel, look: PlantLook): Picture {
  plant.setPosture(postureFor(look.healthState, look.personality))
  renderer.render(scene, camera)
  return {
    name: pictureName(look),
    picture: renderer.domElement.toDataURL('image/webp', QUALITY),
    touches: touchesEdge(),
  }
}

function figure(picture: Picture, label: string): HTMLElement {
  const cell = document.createElement('td')
  const image = document.createElement('img')
  image.src = picture.picture
  image.width = shownWidth
  image.height = Math.round(shownWidth * (HEIGHT / WIDTH))
  image.alt = ''
  image.title = picture.name
  if (picture.touches) image.className = 'touches'
  cell.append(image, label)
  return cell
}

function row(heading: string, cells: HTMLElement[]): HTMLTableRowElement {
  const tableRow = document.createElement('tr')
  const header = document.createElement('th')
  header.textContent = heading
  tableRow.append(header, ...cells)
  return tableRow
}

const shapes = [...new Set(PLANT_LOOKS.map((look) => look.shape))]

// ?view=states: every shape through the five states at 1x with no nature's
// touch, so each state can be judged on its own before nature is laid on top.
function drawStates() {
  const table = document.createElement('table')
  table.append(
    row(
      '',
      healthStateSchema.options.map((state) => Object.assign(document.createElement('th'), { textContent: state })),
    ),
  )
  for (const shape of shapes) {
    const plant = createPlant(shape, materials, PLANT_SIZE)
    scene.add(plant.object)
    const cells = healthStateSchema.options.map((healthState) => {
      plant.setPosture({ ...postureFor(healthState, 'needy'), lean: 0, hasFallenLeaf: false })
      renderer.render(scene, camera)
      const picture = {
        name: `${shape}-${healthState}`,
        picture: renderer.domElement.toDataURL('image/webp', QUALITY),
        touches: touchesEdge(),
      }
      return figure(picture, '')
    })
    table.append(row(shape, cells))
    scene.remove(plant.object)
    plant.dispose()
  }
  document.body.append(table)
}

// The shut house, lights on then off, saved square at twice the size a page draws it.
function drawShutHouse(): Picture[] {
  const shutScene = new Scene()
  const light = createSunnyLight()
  castShadows(light.sun)
  light.sun.shadow.mapSize.set(2048, 2048)
  aimSunAt(light.sun, SHUT_FRAME.lookAt, SHUT_SHADOW_REACH)
  const ground = createGround()
  const house = createShutHouse()
  shutScene.add(light.sky, light.sun, light.sun.target, ground.mesh, house.stand)
  const { half, lookAt } = SHUT_FRAME
  const shutCamera = new OrthographicCamera(-half, half, half, -half, -50, 200)
  shutCamera.position.copy(lookAt).add(VIEW_DIRECTION)
  shutCamera.lookAt(lookAt)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  renderer.setSize(SHUT_PICTURE_PX, SHUT_PICTURE_PX)

  const drawn = [SHUT_PICTURES.lit, SHUT_PICTURES.unlit].map((name) => {
    house.setLit(name === SHUT_PICTURES.lit)
    renderer.render(shutScene, shutCamera)
    return { name, picture: renderer.domElement.toDataURL('image/webp', QUALITY), touches: touchesEdge() }
  })
  house.dispose()
  ground.dispose()
  return drawn
}

// One empty room of each kind as a house of its own, whose back walls already stand
// full height. One frame, in metres, holds every kind, so they compare on the rail.
const ROOM_HALF_HEIGHT = 3.3
const ROOM_LOOK_AT = new Vector3(CELL / 2, 1, CELL / 2)
const ROOM_SHADOW_REACH = 7
// Saved at four times the size the rail draws it.
const ROOM_SAVED_TIMES = 4

function drawRooms(): Picture[] {
  const light = createSunnyLight()
  castShadows(light.sun)
  light.sun.shadow.mapSize.set(2048, 2048)
  aimSunAt(light.sun, ROOM_LOOK_AT, ROOM_SHADOW_REACH)
  const roomScene = new Scene()
  roomScene.add(light.sky, light.sun, light.sun.target)
  const { width, height } = ROOM_PICTURE_PX
  const halfWidth = ROOM_HALF_HEIGHT * (width / height)
  const roomCamera = new OrthographicCamera(-halfWidth, halfWidth, ROOM_HALF_HEIGHT, -ROOM_HALF_HEIGHT, -50, 200)
  roomCamera.position.copy(ROOM_LOOK_AT).add(VIEW_DIRECTION)
  roomCamera.lookAt(ROOM_LOOK_AT)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  const pixels = ROOM_SAVED_TIMES / PIXEL_RATIO
  renderer.setSize(width * pixels, height * pixels)

  return ROOM_KINDS.map((kind, id) => {
    const house = buildHouse([{ id, kind, outdoor: kind === 'garden' || kind === 'balcony', plants: [] }])
    house.plot.object.visible = false
    roomScene.add(house.object)
    renderer.render(roomScene, roomCamera)
    const picture = renderer.domElement.toDataURL('image/webp', QUALITY)
    const touches = touchesEdge()
    roomScene.remove(house.object)
    house.dispose()
    return { name: roomPictureName(kind), picture, touches }
  })
}

// view "house": the shut house alone, and view "rooms": the rail's pictures, each
// large and at the size a page draws it.
function showLarge(drawn: Picture[], sizes: { width: number; height: number }[]) {
  const table = document.createElement('table')
  for (const { width, height } of sizes) {
    const cells = drawn.map(({ name, picture, touches }) => {
      const cell = document.createElement('td')
      const image = Object.assign(document.createElement('img'), { src: picture, width, height, alt: '' })
      if (touches) image.className = 'touches'
      cell.append(image, name)
      return cell
    })
    table.append(row(`${width}px`, cells))
  }
  document.body.append(table)
}

function square(size: number) {
  return { width: size, height: size }
}

const LARGE_ROOM = {
  width: ROOM_PICTURE_PX.width * ROOM_SAVED_TIMES,
  height: ROOM_PICTURE_PX.height * ROOM_SAVED_TIMES,
}

const pictures: Picture[] = []
if (view === 'states') drawStates()
else if (view === 'house') showLarge(drawShutHouse(), [square(SHUT_PICTURE_PX * 2), square(SHUT_PICTURE_PX)])
else if (view === 'rooms') showLarge(drawRooms(), [LARGE_ROOM, ROOM_PICTURE_PX])
else {
  for (const shape of shapes) {
    const plant = createPlant(shape, materials, PLANT_SIZE)
    scene.add(plant.object)
    const heading = document.createElement('h2')
    heading.textContent = shape
    const table = document.createElement('table')
    table.append(
      row(
        '',
        personalitySchema.options.map((nature) => Object.assign(document.createElement('th'), { textContent: nature })),
      ),
    )
    const looks = PLANT_LOOKS.filter((look) => look.shape === shape)
    for (const healthState of [...new Set(looks.map((look) => look.healthState))]) {
      const cells = looks
        .filter((look) => look.healthState === healthState)
        .map((look) => {
          const picture = draw(plant, look)
          pictures.push(picture)
          return figure(picture, healthState === 'thriving' ? 'every nature' : '')
        })
      table.append(row(healthState, cells))
    }
    document.body.append(heading, table)
    scene.remove(plant.object)
    plant.dispose()
  }
  // Last: it turns shadows on, which the plants' pictures are drawn without.
  const shutHouse = drawShutHouse()
  pictures.push(...shutHouse)
  showLarge(shutHouse, [square(SHUT_PICTURE_PX / 2)])
  const rooms = drawRooms()
  pictures.push(...rooms)
  showLarge(rooms, [LARGE_ROOM, ROOM_PICTURE_PX])
}

Object.assign(window, { plantPictures: pictures, plantPicturesDone: true })
