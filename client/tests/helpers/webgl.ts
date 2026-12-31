import type { Page } from '@playwright/test'

// The house can be drawn only where the browser gives WebGL2; a test of it skips
// itself elsewhere, saying why, rather than failing.
export async function hasWebGL2(page: Page): Promise<boolean> {
  return page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2')))
}

// A browser that gives no WebGL2, from the next page load on. Other canvases still work.
export async function withholdWebGL2(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...kwargs: unknown[]) {
      return kind === 'webgl2' ? null : Reflect.apply(getContext, this, [kind, ...kwargs])
    } as typeof getContext
  })
}
