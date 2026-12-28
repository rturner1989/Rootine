import { Color, type Line, type LineDashedMaterial, type Mesh, type MeshBasicMaterial } from 'three'
import { describe, expect, it } from 'vitest'
import { COLOURS } from '../../../src/scene/colours'
import { CELL } from '../../../src/scene/house/plan'
import { createPlot } from '../../../src/scene/house/plot'

function partsOf(plot: ReturnType<typeof createPlot>) {
  const [fill, edge] = plot.object.children as [Mesh, Line]
  return { fill, edge, fillPaint: fill.material as MeshBasicMaterial, edgePaint: edge.material as LineDashedMaterial }
}

describe('createPlot', () => {
  it('lies flat in the middle of its cell, a pale fill with a dashed edge', () => {
    const plot = createPlot(2, 0)
    const { fill, fillPaint, edgePaint } = partsOf(plot)

    expect(plot.centre.x).toBe(2.5 * CELL)
    expect(plot.centre.z).toBe(0.5 * CELL)
    expect(fill.position.x).toBe(2.5 * CELL)
    expect(fill.userData.plot).toBe(true)
    expect(fillPaint.color.equals(new Color(COLOURS.paper))).toBe(true)
    expect(edgePaint.color.equals(new Color(COLOURS.controlEdge))).toBe(true)
    expect(edgePaint.dashSize).toBeGreaterThan(0)
  })

  it('turns mint with an emerald edge while hovered, and back', () => {
    const plot = createPlot(0, -1)
    plot.setHovered(true)
    expect(partsOf(plot).fillPaint.color.equals(new Color(COLOURS.mint))).toBe(true)
    expect(partsOf(plot).edgePaint.color.equals(new Color(COLOURS.emerald))).toBe(true)

    plot.setHovered(false)
    expect(partsOf(plot).fillPaint.color.equals(new Color(COLOURS.paper))).toBe(true)
  })

  it('frees what it made', () => {
    const plot = createPlot(1, 1)
    const { fill, edge, fillPaint, edgePaint } = partsOf(plot)
    let freed = 0
    for (const disposable of [fill.geometry, edge.geometry, fillPaint, edgePaint])
      disposable.addEventListener('dispose', () => {
        freed++
      })

    plot.dispose()
    expect(freed).toBe(4)
  })
})
