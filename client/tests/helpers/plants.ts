import { expect, type Page } from '@playwright/test'

// Adds a Snake Plant from a room on Home, which stays on Home, then opens it.
// Returns the plant's path.
export async function addPlantAndOpen(page: Page, nickname = 'Hisser'): Promise<string> {
  await page
    .getByRole('button', { name: /^Add a plant to/ })
    .first()
    .click()
  const dialog = page.getByRole('dialog', { name: /Add a plant/ })
  await dialog
    .getByRole('button', { name: /Snake Plant/i })
    .first()
    .click()
  await dialog.getByLabel('Nickname').fill(nickname)
  await dialog.getByRole('button', { name: /^Add plant$/i }).click()
  await expect(dialog).toBeHidden()

  await page.getByRole('link', { name: new RegExp(`^${nickname},`) }).click()
  await expect(page).toHaveURL(/\/plants\/\d+$/)
  return new URL(page.url()).pathname
}
