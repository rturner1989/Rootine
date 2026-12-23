import { expect, type Page } from '@playwright/test'
import { completeOnboarding, registerUser } from '../helpers/onboarding'
import { test } from '../helpers/test'

async function registerAndOnboard(page: Page): Promise<void> {
  await registerUser(page, 'Search Tester')
  await completeOnboarding(page, { spaces: ['Living Room'] })
  // The shortcut listens once the app's layout is up.
  await expect(page.getByRole('button', { name: /Search plants, rooms, species/ })).toBeVisible()
}

test.describe('Search everything', () => {
  test('opens with the shortcut and goes to a room by keyboard', async ({ page }) => {
    await registerAndOnboard(page)

    await page.keyboard.press('ControlOrMeta+k')
    const field = page.getByRole('combobox', { name: /Plants, rooms, species/ })
    await expect(field).toBeFocused()

    await field.fill('living')
    await expect(page.getByRole('option', { name: /^Living Room/ })).toBeVisible()
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/house\?space_id=\d+$/)
  })

  test('scrolls to the room it opens, from another page', async ({ page }) => {
    await registerUser(page, 'Search Tester')
    await completeOnboarding(page, { spaces: ['Living Room', 'Kitchen', 'Bedroom', 'Bathroom', 'Hallway', 'Study'] })
    await page.setViewportSize({ width: 1280, height: 500 })
    await page.goto('/house')
    const study = page.getByRole('button', { name: 'Study actions' })
    await expect(study).toBeAttached()
    await expect(study).not.toBeInViewport()

    await page.getByRole('link', { name: 'Journal' }).click()
    await expect(page).toHaveURL(/journal/)
    await page.getByRole('button', { name: /Search plants, rooms, species/ }).click()
    await page.getByRole('combobox', { name: /Plants, rooms, species/ }).fill('study')
    await page.getByRole('option', { name: /^Study/ }).click()
    await expect(page).toHaveURL(/space_id/)
    await expect(study).toBeInViewport()
  })

  test('finds saved species only, and hands the rest to Find a plant', async ({ page }) => {
    await registerAndOnboard(page)
    const speciesSearches: URL[] = []
    page.on('request', (request) => {
      const url = new URL(request.url())
      if (url.pathname === '/api/v1/species' && url.searchParams.has('q')) speciesSearches.push(url)
    })

    await page.getByRole('button', { name: /Search plants, rooms, species/ }).click()
    await page.getByRole('combobox', { name: /Plants, rooms, species/ }).fill('fern')
    await expect(page.getByRole('option', { name: /Boston Fern/ })).toBeVisible()
    expect(speciesSearches.map((url) => url.searchParams.get('scope'))).toEqual(['local'])

    await page.getByRole('option', { name: /Search all species for “fern”/ }).click()
    await expect(page).toHaveURL(/\/encyclopedia\?q=fern$/)
    await expect(page.getByPlaceholder(/Search all species/i)).toHaveValue('fern')
    await expect(page.getByText(/maidenhair fern/i).first()).toBeVisible()
  })

  test('adds a space from the journal', async ({ page }) => {
    await registerAndOnboard(page)
    await page.goto('/journal')

    await page.getByRole('button', { name: /Search plants, rooms, species/ }).click()
    await page.getByRole('option', { name: /Add a space/ }).click()

    await expect(page.getByRole('combobox')).toHaveCount(0)
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Name').fill('Loft')
    await dialog.getByRole('button', { name: /Continue/ }).click()
    await dialog.getByRole('button', { name: 'Add space' }).click()
    await expect(dialog.getByText(/Loft added/)).toBeVisible()
    await expect(page).toHaveURL(/\/journal$/)
  })
})
