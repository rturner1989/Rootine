import type { Page } from '@playwright/test'

// The house can be drawn only where the browser gives WebGL2; a test of it skips
// itself elsewhere, saying why, rather than failing.
export async function hasWebGL2(page: Page): Promise<boolean> {
  return page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2')))
}
