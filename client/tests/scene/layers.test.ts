import { BoxGeometry, EdgesGeometry, Group, LineSegments, Mesh, PointLight } from 'three'
import { describe, expect, it } from 'vitest'
import { SHOWN_LAYER, setDrawn } from '../../src/scene/layers'

describe('setDrawn', () => {
  it('leaves meshes and lines out and brings them back, other layers kept', () => {
    const wall = new Mesh(new BoxGeometry())
    wall.layers.enable(1)
    const edges = new LineSegments(new EdgesGeometry(wall.geometry))
    const room = new Group().add(new Group().add(wall, edges))

    setDrawn(room, false)
    expect([wall, edges].map((piece) => piece.layers.isEnabled(SHOWN_LAYER))).toEqual([false, false])
    expect(wall.layers.isEnabled(1)).toBe(true)

    setDrawn(room, true)
    expect([wall, edges].map((piece) => piece.layers.isEnabled(SHOWN_LAYER))).toEqual([true, true])
  })

  it('never leaves a light out, which would rebuild every material', () => {
    const lamp = new PointLight()
    setDrawn(new Group().add(lamp), false)

    expect(lamp.layers.isEnabled(SHOWN_LAYER)).toBe(true)
  })
})
