import { expect, type Page } from '@playwright/test'
import { completeOnboarding, registerUser, saveHomeView } from '../helpers/onboarding'
import { plantRecord } from '../helpers/records'
import { test } from '../helpers/test'
import { hasWebGL2 } from '../helpers/webgl'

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
    await expect(page).toHaveURL(/\/spaces\/\d+$/)
  })

  test('goes to the first room by Rooms, whatever page it is opened on', async ({ page }) => {
    const { email } = await registerUser(page, 'Search Tester')
    await completeOnboarding(page, { spaces: ['Living Room', 'Kitchen'] })
    saveHomeView(email, 'house')
    test.skip(!(await hasWebGL2(page)), "This browser gives no WebGL2, so the house can't be drawn here")
    await page.goto('/journal')
    await expect(page.getByRole('button', { name: /Search plants, rooms, species/ })).toBeVisible()

    await page.keyboard.press('ControlOrMeta+k')
    await page.getByRole('option', { name: /^Rooms/ }).click()
    await expect(page).toHaveURL(/\/spaces\/\d+$/)
    await expect(page.getByText('Room 1 of 2')).toBeVisible({ timeout: 20_000 })
  })

  test('shows its actions on opening, and reaches them by keyboard in a short window', async ({ page }) => {
    await registerUser(page, 'Search Tester')
    await completeOnboarding(page, { spaces: ['Living Room'] })
    const plants = [1, 2, 3].map((id) => plantRecord({ id, nickname: `Plant ${id}` }))
    await page.route('**/api/v1/plants', (route) => route.fulfill({ json: plants }))
    await page.setViewportSize({ width: 1440, height: 780 })
    await page.reload()
    await expect(page.getByRole('button', { name: /Search plants, rooms, species/ })).toBeVisible()

    await page.keyboard.press('ControlOrMeta+k')
    const lastAction = page.getByRole('option', { name: /^Add a space/ })
    await expect(page.getByRole('option', { name: /^Plant 3/ })).toBeVisible()
    await expect(lastAction).toBeInViewport({ ratio: 1 })

    await page.setViewportSize({ width: 1440, height: 560 })
    await expect(lastAction).not.toBeInViewport({ ratio: 1 })
    for (let row = 0; row < 10; row++) await page.keyboard.press('ArrowDown')
    await expect(lastAction).toBeInViewport({ ratio: 1 })
    await expect(page.getByRole('button', { name: 'Close Search everything' })).toBeInViewport({ ratio: 1 })
  })

  test('scrolls to the room it opens, from another page', async ({ page }) => {
    await registerUser(page, 'Search Tester')
    await completeOnboarding(page, { spaces: ['Living Room', 'Kitchen', 'Bedroom', 'Bathroom', 'Hallway', 'Study'] })
    await page.setViewportSize({ width: 1280, height: 500 })
    await page.goto('/')
    const study = page.getByRole('button', { name: 'Study actions' })
    await expect(study).toBeAttached()
    await expect(study).not.toBeInViewport()

    await page.getByRole('link', { name: 'Journal' }).click()
    await expect(page).toHaveURL(/journal/)
    await page.getByRole('button', { name: /Search plants, rooms, species/ }).click()
    await page.getByRole('combobox', { name: /Plants, rooms, species/ }).fill('study')
    // On a slow machine the leaving page was laid out once more after the
    // scroll, which moved the page back up.
    const devtools = await page.context().newCDPSession(page)
    await devtools.send('Emulation.setCPUThrottlingRate', { rate: 4 })
    await page.getByRole('option', { name: /^Study/ }).click()
    await expect(page).toHaveURL(/\/spaces\/\d+$/)
    await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toHaveCount(1)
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
