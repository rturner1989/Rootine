import { expect, type Locator, type Page } from '@playwright/test'

export const WIDTHS = [1024, 1200, 1440, 1920, 2560]
const HEIGHT = 900

// Measuring waits until the layer has faded in, its skeletons have gone and
// nothing has moved for a few frames. Both halves are needed: Motion moves
// things from JavaScript, which the browser doesn't list as animating, and an
// animation still in its delay hasn't moved anything yet.
async function waitUntilStill(layer: Locator): Promise<void> {
  await layer.evaluate(async (element) => {
    const STILL_FRAMES = 5
    const GIVE_UP_MS = 5000
    const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve))

    function snapshot(): string {
      return [element, ...element.querySelectorAll('*')]
        .map((node) => {
          const { x, y, width, height } = node.getBoundingClientRect()
          return `${x},${y},${width},${height},${getComputedStyle(node).opacity}`
        })
        .join('|')
    }

    function isBusy(): boolean {
      if (element.querySelector('.skeleton-reveal')) return true
      return element.getAnimations({ subtree: true }).some((animation) => {
        const isEndless = animation.effect?.getComputedTiming().iterations === Number.POSITIVE_INFINITY
        return animation.playState === 'running' && !isEndless
      })
    }

    const startedAt = performance.now()
    let previous = ''
    let still = 0
    while (still < STILL_FRAMES) {
      if (performance.now() - startedAt > GIVE_UP_MS) throw new Error('The layout never held still')
      await nextFrame()
      const current = snapshot()
      const isShown = element.checkVisibility({ opacityProperty: true })
      still = isShown && !isBusy() && current === previous ? still + 1 : 0
      previous = current
    }
  })
}

// Three questions, asked of the page, or of the dialog or menu open over it:
//
//   tooWide      does anything run past the window, <main> or the dialog, spill
//                text out of its own box, or grow a sideways scrollbar?
//                `overflow-x-auto` boxes and hidden decoration may.
//   overlapping  do two controls share space? Each box is trimmed to the
//                scrolling areas around it, so a field scrolled out of sight
//                is not "under" the dialog's buttons. A radio drawn as its
//                label is measured by the label.
//   cutOff       does a box hide part of some text or a control? An ellipsis or
//                a line clamp shortens text on purpose, so from there on the
//                shortened box is what must fit. What sits in a scrolling area
//                can be scrolled to.
function measure(layer: HTMLElement) {
  const TOLERANCE = 1
  const CONTROLS = 'a[href], button, input, select, textarea, [role="switch"], [role="menuitem"]'

  type Box = { left: number; right: number; top: number; bottom: number }

  const main = document.getElementById('main-content')
  const isPage = layer === document.body
  const elements = [...layer.querySelectorAll<HTMLElement>('*')].filter((element) =>
    element.checkVisibility({ visibilityProperty: true, opacityProperty: true }),
  )

  function describe(element: HTMLElement): string {
    const label = element.getAttribute('aria-label') ?? element.textContent ?? ''
    return `${element.tagName.toLowerCase()} "${label.trim().slice(0, 40)}" .${element.className}`.slice(0, 140)
  }

  function holdsText(element: HTMLElement): boolean {
    return [...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim())
  }

  function visibleBox(element: HTMLElement): Box {
    const { left, right, top, bottom } = element.getBoundingClientRect()
    const box = { left, right, top, bottom }
    for (let parent = element.parentElement; parent; parent = parent.parentElement) {
      if (/visible/.test(getComputedStyle(parent).overflow)) continue
      const edge = parent.getBoundingClientRect()
      box.left = Math.max(box.left, edge.left)
      box.right = Math.min(box.right, edge.right)
      box.top = Math.max(box.top, edge.top)
      box.bottom = Math.min(box.bottom, edge.bottom)
    }
    return box
  }

  function collide(first: Box, second: Box): boolean {
    const across = Math.min(first.right, second.right) - Math.max(first.left, second.left)
    const down = Math.min(first.bottom, second.bottom) - Math.max(first.top, second.top)
    return across > TOLERANCE && down > TOLERANCE
  }

  const root = document.documentElement

  function frameOf(element: HTMLElement): HTMLElement {
    if (!isPage) return element === layer ? root : layer
    return main?.contains(element) ? main : root
  }

  const tooWide: string[] = []
  if (root.scrollWidth > root.clientWidth) tooWide.push(`the page, by ${root.scrollWidth - root.clientWidth}px`)
  for (const element of isPage ? elements : [layer, ...elements]) {
    if (element.closest('.overflow-x-auto, [aria-hidden="true"]')) continue
    const box = element.getBoundingClientRect()
    if (box.width <= TOLERANCE) continue
    const edge = frameOf(element).getBoundingClientRect()
    if (box.right > edge.right + TOLERANCE || box.left < edge.left - TOLERANCE) tooWide.push(describe(element))
    const canScroll = /auto|scroll/.test(getComputedStyle(element).overflowX)
    if (canScroll && element.scrollWidth > element.clientWidth + TOLERANCE) {
      tooWide.push(`${describe(element)} scrolls sideways`)
    }
    const spills = getComputedStyle(element).overflowX === 'visible' && holdsText(element)
    if (spills && element.scrollWidth > element.clientWidth + TOLERANCE && element.clientWidth > 0) {
      tooWide.push(`${describe(element)} spills its text`)
    }
  }

  const controls = [
    ...new Set(
      elements
        .filter((element) => element.matches(CONTROLS))
        .map((control) => (control.closest('.sr-only') ? control.closest('label') : control))
        .filter((control) => control !== null),
    ),
  ]
  const boxes = controls.map(visibleBox)
  const overlapping = controls.flatMap((control, index) =>
    controls
      .slice(index + 1)
      .filter((other, offset) => {
        if (control.contains(other) || other.contains(control)) return false
        return collide(boxes[index] as Box, boxes[index + 1 + offset] as Box)
      })
      .map((other) => `${describe(control)} and ${describe(other)}`),
  )

  const pen = document.createElement('canvas').getContext('2d') as CanvasRenderingContext2D

  // The letters as drawn, tails included. The browser's box for a line of text is
  // the font's, which is taller than the letters and would report a tight line.
  function inkBox(element: HTMLElement): Box {
    const style = getComputedStyle(element)
    // Not style.font: it is empty when a part has no shorthand, like tabular-nums.
    pen.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
    const ink: Box = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity }
    for (const node of element.childNodes) {
      const text = node.textContent?.trim()
      if (node.nodeType !== Node.TEXT_NODE || !text) continue

      const range = document.createRange()
      range.selectNodeContents(node)
      const letters = pen.measureText(style.textTransform === 'uppercase' ? text.toUpperCase() : text)
      for (const line of range.getClientRects()) {
        const baseline = line.top + letters.fontBoundingBoxAscent
        ink.left = Math.min(ink.left, line.left)
        ink.right = Math.max(ink.right, line.right)
        ink.top = Math.min(ink.top, baseline - letters.actualBoundingBoxAscent)
        ink.bottom = Math.max(ink.bottom, baseline + letters.actualBoundingBoxDescent)
      }
    }
    return ink
  }

  function isCutOff(start: Box, from: HTMLElement | null): boolean {
    let box = start
    let across = true
    let down = true
    for (let parent = from; parent && (across || down); parent = parent.parentElement) {
      const style = getComputedStyle(parent)
      const edge = parent.getBoundingClientRect()
      const isClamped = style.webkitLineClamp !== 'none'
      const isShortened = isClamped || style.textOverflow === 'ellipsis'
      if (/auto|scroll/.test(style.overflowX)) across = false
      if (/auto|scroll/.test(style.overflowY)) down = false
      const pastSide = box.right > edge.right + TOLERANCE || box.left < edge.left - TOLERANCE
      const pastEnd = box.bottom > edge.bottom + TOLERANCE || box.top < edge.top - TOLERANCE
      if (across && !isShortened && /hidden|clip/.test(style.overflowX) && pastSide) return true
      if (down && !isClamped && /hidden|clip/.test(style.overflowY) && pastEnd) return true
      if (isShortened) box = edge
    }
    return false
  }

  const cutText = elements.filter(
    (element) => holdsText(element) && !element.closest('.sr-only') && isCutOff(inkBox(element), element),
  )
  const cutControls = controls.filter((control) => isCutOff(control.getBoundingClientRect(), control.parentElement))
  const cutOff = [...new Set([...cutText, ...cutControls])].map(describe)

  if (controls.length === 0) throw new Error('Nothing to measure: no controls are showing')

  return { tooWide, overlapping, cutOff }
}

// Checks what is on screen now: the page, or `layer` alone when one is open.
export async function expectSoundLayout(
  page: Page,
  where: string,
  layer: Locator = page.locator('body'),
): Promise<void> {
  await waitUntilStill(layer)
  const window = page.viewportSize()
  expect(await layer.evaluate(measure), `${where} at ${window?.width} × ${window?.height}`).toEqual({
    tooWide: [],
    overlapping: [],
    cutOff: [],
  })
}

// Resizes rather than reloading, which is what keeps five widths affordable.
export async function expectSoundLayoutAt(page: Page, widths: number[], where: string, layer?: Locator): Promise<void> {
  for (const width of widths) {
    await page.setViewportSize({ width, height: HEIGHT })
    await expectSoundLayout(page, where, layer)
  }
}

// How much of a control is out of sight, cut off by the window or by any box
// it scrolls in.
function hiddenPixels(element: Element): Promise<number> {
  return new Promise((resolve) => {
    const observer = new IntersectionObserver(([entry]) => {
      observer.disconnect()
      const { boundingClientRect: whole, intersectionRect: seen } = entry
      resolve(Math.max(whole.width - seen.width, whole.height - seen.height))
    })
    observer.observe(element)
  })
}

// Playwright scrolls boxes that hide their overflow, which a person can't, so a
// control reached that way is out of reach. Browsers scroll by whole pixels, so
// the end of content with a fractional height can stay under a pixel short.
export async function expectReachable(control: Locator): Promise<void> {
  await control.scrollIntoViewIfNeeded()
  await expect.poll(() => control.evaluate(hiddenPixels), { message: 'pixels out of sight' }).toBeLessThan(1)
  const forced = await control.evaluate((element) => {
    const moved: string[] = []
    for (let box = element.parentElement; box; box = box.parentElement) {
      const isLocked = !/auto|scroll/.test(getComputedStyle(box).overflowY)
      if (isLocked && box !== document.documentElement && box.scrollTop > 0) moved.push(box.className)
    }
    return moved
  })
  expect(forced, 'scrolled a box that a person cannot scroll').toEqual([])
}
