import {
  BufferGeometry,
  Color,
  Group,
  Line,
  LineDashedMaterial,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Vector3,
} from 'three'
import { COLOURS } from '../colours'
import { CELL } from './plan'

// The empty plot: a dashed outline over a pale fill, flat on the ground in one
// cell, as the prototype's plot draws it. It marks the action, Add a space, not
// where the next room will land. Hovered, it turns mint with an emerald edge.
const INSET = 0.35
const LIFT = 0.02
const FILL_OPACITY = 0.45
const DASH = { dashSize: 0.32, gapSize: 0.26 }

export type Plot = {
  object: Group
  centre: Vector3
  column: number
  row: number
  setHovered: (isHovered: boolean) => void
  setShown: (share: number) => void
  dispose: () => void
}

export function createPlot(column: number, row: number): Plot {
  const side = CELL - INSET * 2
  const centre = new Vector3((column + 0.5) * CELL, LIFT, (row + 0.5) * CELL)

  const fillMaterial = new MeshBasicMaterial({ color: COLOURS.paper, transparent: true, opacity: FILL_OPACITY })
  const fill = new Mesh(new PlaneGeometry(side, side), fillMaterial)
  fill.rotation.x = -Math.PI / 2
  fill.position.copy(centre)
  fill.userData.plot = true

  const half = side / 2
  // Back to the first corner, not a LineLoop: the dashes run on along the closing side.
  const corners = [
    new Vector3(-half, 0, -half),
    new Vector3(half, 0, -half),
    new Vector3(half, 0, half),
    new Vector3(-half, 0, half),
    new Vector3(-half, 0, -half),
  ]
  const edgeMaterial = new LineDashedMaterial({ color: COLOURS.controlEdge, transparent: true, ...DASH })
  let hovered = false
  let shown = 1

  function paint() {
    fillMaterial.color = new Color(hovered ? COLOURS.mint : COLOURS.paper)
    fillMaterial.opacity = (hovered ? 1 : FILL_OPACITY) * shown
    edgeMaterial.color = new Color(hovered ? COLOURS.emerald : COLOURS.controlEdge)
    edgeMaterial.opacity = shown
    object.visible = shown > 0
  }
  const edge = new Line(new BufferGeometry().setFromPoints(corners), edgeMaterial)
  edge.computeLineDistances()
  edge.position.copy(centre).setY(LIFT * 2)

  const object = new Group()
  object.add(fill, edge)

  // setShown fades it out while a plant stands in front: the plot belongs to
  // the house view alone.
  return {
    object,
    centre,
    column,
    row,
    setHovered: (isHovered) => {
      hovered = isHovered
      paint()
    },
    setShown: (share) => {
      shown = share
      paint()
    },
    dispose: () => {
      fill.geometry.dispose()
      edge.geometry.dispose()
      fillMaterial.dispose()
      edgeMaterial.dispose()
    },
  }
}
