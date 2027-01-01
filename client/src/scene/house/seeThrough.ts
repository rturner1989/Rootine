import { DoubleSide, LineSegments, type Material, Mesh, MeshBasicMaterial, type Object3D } from 'three'
import { SHOWN_LAYER } from '../layers'

// Fades one object in or out. Rooms share their materials, so one can't be
// faded by changing them: while it is part-shown its pieces wear see-through
// copies, and get their own back once it is fully there.
//
// See-through card would show its own far walls through its near ones, so each
// piece is first drawn as depth alone, which leaves only its nearest face to fade.
//
// Asked again on every frame, it also catches a plant that arrived or changed
// its posture since the last one. A hidden object's lamps stay in the scene:
// three.js rebuilds every material when the number of lights changes.

export type SeeThrough = {
  setShown: (share: number) => void
  dispose: () => void
}

type Piece = Mesh | LineSegments

// `order` says which of several fading objects is drawn first.
export function createSeeThrough(root: Object3D, order: number): SeeThrough {
  const copies = new Map<Material, Material>()
  const originals = new Map<Material, Material>()
  const depthPieces = new Map<Mesh, Mesh>()
  const depthOnly = new MeshBasicMaterial({
    colorWrite: false,
    transparent: true,
    side: DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: 2,
    polygonOffsetUnits: 2,
  })

  function pieces(): Piece[] {
    const found: Piece[] = []
    root.traverse((child) => {
      const isPiece = child instanceof Mesh || child instanceof LineSegments
      if (isPiece && child.material !== depthOnly) found.push(child)
    })
    return found
  }

  function copyOf(material: Material): Material {
    if (originals.has(material)) return material

    const known = copies.get(material)
    if (known) return known

    const copy = material.clone()
    copy.transparent = true
    copies.set(material, copy)
    originals.set(copy, material)
    return copy
  }

  function wear(piece: Piece, swap: (material: Material) => Material) {
    piece.material = Array.isArray(piece.material) ? piece.material.map(swap) : swap(piece.material)
  }

  function drawDepthFirst(piece: Mesh) {
    const known = depthPieces.get(piece)
    if (known) {
      known.geometry = piece.geometry
      return
    }
    const depthPiece = new Mesh(piece.geometry, depthOnly)
    depthPiece.renderOrder = order
    depthPieces.set(piece, depthPiece)
    piece.add(depthPiece)
  }

  function restore() {
    for (const depthPiece of depthPieces.values()) depthPiece.removeFromParent()
    depthPieces.clear()
    for (const piece of pieces()) {
      piece.layers.enable(SHOWN_LAYER)
      piece.renderOrder = 0
      wear(piece, (material) => originals.get(material) ?? material)
    }
  }

  function setShown(share: number) {
    if (share >= 1) {
      restore()
      return
    }

    for (const piece of pieces()) {
      if (share <= 0) piece.layers.disable(SHOWN_LAYER)
      else piece.layers.enable(SHOWN_LAYER)
      piece.renderOrder = order + 0.5
      wear(piece, copyOf)
      if (piece instanceof Mesh) drawDepthFirst(piece)
    }
    for (const depthPiece of depthPieces.values()) {
      if (share <= 0) depthPiece.layers.disable(SHOWN_LAYER)
      else depthPiece.layers.enable(SHOWN_LAYER)
    }
    for (const [original, copy] of copies) copy.opacity = original.opacity * share
  }

  return {
    setShown,
    dispose: () => {
      restore()
      for (const copy of copies.values()) copy.dispose()
      depthOnly.dispose()
    },
  }
}
