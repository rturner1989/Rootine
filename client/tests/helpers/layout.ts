import { expect, type Locator, type Page } from '@playwright/test'

export const WIDTHS = [1024, 1200, 1440, 1920, 2560]
const HEIGHT = 900

// Entrances and exits move boxes, so measuring waits for them. Endless loops
// (skeleton shimmer, the overdue pulse) never finish and don't count.
async function waitForMotion(page: Page): Promise<void> {
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every(
        (animation) =>
          animation.playState !== 'running' ||
          animation.effect?.getComputedTiming().iterations === Number.POSITIVE_INFINITY,
      ),
  )
}

// Three questions, asked of the page, or of the dialog or menu open over it:
//
//   tooWide      does anything run past the window, <main> or the dialog, spill
//                text out of its own box, or grow a sideways scrollbar?
//                `overflow-x-auto` boxes and hidden decoration may.
//   overlapping  do two controls share space? Each box is trimmed to the
//                scrolling areas around it, so a field scrolled out of sight
//                is not "under" the dialog's buttons.
//   cutOff       does text have less room than it needs, in a box that hides
//                the rest? An ellipsis or a line clamp is on purpose.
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

  const controls = elements.filter((element) => element.matches(CONTROLS) && !element.closest('.sr-only'))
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

  const cutOff = elements
    .filter(holdsText)
    .filter((element) => {
      const style = getComputedStyle(element)
      const onPurpose = style.textOverflow === 'ellipsis' || style.webkitLineClamp !== 'none'
      if (onPurpose || element.closest('.sr-only')) return false
      const hides = /hidden|clip/.test(style.overflow)
      const tooLong = element.scrollWidth > element.clientWidth + TOLERANCE
      const tooTall = element.scrollHeight > element.clientHeight + TOLERANCE
      return hides && (tooLong || tooTall)
    })
    .map(describe)

  return { tooWide, overlapping, cutOff }
}

// Checks what is on screen now: the page, or `layer` alone when one is open.
export async function expectSoundLayout(
  page: Page,
  where: string,
  layer: Locator = page.locator('body'),
): Promise<void> {
  await waitForMotion(page)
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
