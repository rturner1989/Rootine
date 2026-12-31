import { expect, type Page } from '@playwright/test'

// The address changes before the page does, and the arriving page takes focus,
// which shuts a menu opened in between. Focus on <main> says it has arrived.
export async function expectArrival(page: Page, url: RegExp): Promise<void> {
  await expect(page).toHaveURL(url)
  await expect(page.getByRole('main')).toBeFocused()
}
