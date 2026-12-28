import { NoToneMapping, OrthographicCamera, Scene, Vector3, WebGLRenderer } from 'three'
import { healthStateSchema } from '../types/plant'
import { personalitySchema } from '../types/species'
import { PLANT_LOOKS, type PlantLook, pictureName } from '../utils/plant/pictures'
import { createSunnyLight } from './light'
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

// The house's camera angle. One frame, in metres, holds every plant, so a
// droop shows as a droop rather than being zoomed away. It puts the pot's base
// 80% of the way down, where the prototype places a plant's marks.
const VIEW_DIRECTION = new Vector3(14, 16.5, 14)
const FRAME_HALF_WIDTH = 0.9
const LOOK_AT = new Vector3(0, 0.68, 0)
const PLANT_SIZE = { height: 1, hang: 0.2 }

const shownWidth = Number(new URLSearchParams(window.location.search).get('width')) || WIDTH / 2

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

const pictures: Picture[] = []
if (new URLSearchParams(window.location.search).get('view') === 'states') drawStates()
else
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

Object.assign(window, { plantPictures: pictures, plantPicturesDone: true })
