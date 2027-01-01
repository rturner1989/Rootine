import { LineSegments, Mesh, type Object3D } from 'three'

// What the camera, the shadow and the pointer see. Leaving something out by
// layer and not by `visible` keeps it from being picked too.
export const SHOWN_LAYER = 0

// Only meshes and lines: a light left out changes the number of lights, and
// three.js then rebuilds every material.
export function setDrawn(object: Object3D, isDrawn: boolean): void {
  object.traverse((child) => {
    if (!(child instanceof Mesh || child instanceof LineSegments)) return

    if (isDrawn) child.layers.enable(SHOWN_LAYER)
    else child.layers.disable(SHOWN_LAYER)
  })
}
