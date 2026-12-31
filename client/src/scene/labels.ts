// Placing labels, with no renderer: where callouts sit so none covers another.

export type LabelPoint = { id: number; x: number; y: number; width: number }

// Callouts nearest the bottom of the canvas keep their place, and any that would
// overlap one already placed, anywhere in the house, moves up above it.
export function stackCallouts(points: LabelPoint[], rise: number): Map<number, number> {
  const placed: LabelPoint[] = []
  const stacked = new Map<number, number>()
  for (const point of [...points].sort((first, second) => second.y - first.y)) {
    let y = point.y
    let moved = true
    while (moved) {
      moved = false
      for (const other of placed) {
        const overlapsAcross = Math.abs(other.x - point.x) < (other.width + point.width) / 2
        if (overlapsAcross && y > other.y - rise && y < other.y + rise) {
          y = other.y - rise
          moved = true
        }
      }
    }
    placed.push({ ...point, y })
    stacked.set(point.id, y)
  }
  return stacked
}

// Each callout's place in the paint order, the highest on screen first. A stem
// and a shadow only fall downwards, so a callout they cross is painted over them.
export function paintOrder(heights: Map<number, number>): Map<number, number> {
  const highestFirst = [...heights].sort(([, first], [, second]) => first - second)
  return new Map(highestFirst.map(([id], index) => [id, index]))
}

// The strip on the left that the cards cover counts as off the canvas; `top`
// lets labels stand a little above it.
export function isOffCanvas(
  x: number,
  y: number,
  canvas: { leftClear: number; top: number; width: number; height: number },
): boolean {
  return x < canvas.leftClear || y < canvas.top || x > canvas.width || y > canvas.height
}
