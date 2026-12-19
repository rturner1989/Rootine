import { expect } from '@playwright/test'
import { completeOnboarding, registerUser } from '../helpers/onboarding'
import { test } from '../helpers/test'

test.describe('Primary navigation — sidebar (≥1200px)', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('user can navigate to every region from the Full sidebar', async ({ page }) => {
    await registerUser(page, 'Robin')
    await completeOnboarding(page)

    const fullSidebar = page.getByRole('navigation', { name: 'Primary' }).first()

    await fullSidebar.getByRole('link', { name: 'House' }).click()
    await expect(page).toHaveURL(/\/house$/)

    await fullSidebar.getByRole('link', { name: 'Journal' }).click()
    await expect(page).toHaveURL(/\/journal$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Everything that has happened' })).toBeVisible()

    await fullSidebar.getByRole('link', { name: 'Encyclopedia' }).click()
    await expect(page).toHaveURL(/\/encyclopedia$/)
    await expect(page.getByRole('heading', { level: 1, name: /Popular species/i })).toBeVisible()

    await fullSidebar.getByRole('link', { name: 'Me' }).click()
    await expect(page).toHaveURL(/\/me$/)

    await fullSidebar.getByRole('link', { name: 'Today' }).click()
    await expect(page).toHaveURL(/\/$/)
  })

  test('bell button is enabled (R8 wired the drawer)', async ({ page }) => {
    await registerUser(page, 'Robin')
    await completeOnboarding(page)

    const bell = page.getByRole('button', { name: /^Notifications/ }).first()
    await expect(bell).toBeEnabled()
  })

  test('sidebar search input is disabled on pages that have not registered a search scope', async ({ page }) => {
    await registerUser(page, 'Robin')
    await completeOnboarding(page)

    const search = page.getByPlaceholder(/Search.*coming soon/i).first()
    await expect(search).toBeDisabled()
  })

  test('the v1 /discover route is gone — visiting it shows the 404 page', async ({ page }) => {
    await registerUser(page, 'Robin')
    await completeOnboarding(page)

    await page.goto('/discover')
    await expect(page.locator('text=404')).toBeVisible()
  })
})

test.describe('Sidebar — collapse toggle (≥1200px)', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('collapsing the sidebar survives a reload, and expanding brings it back', async ({ page }) => {
    await registerUser(page, 'Robin')
    await completeOnboarding(page)

    await page.getByRole('button', { name: 'Collapse sidebar' }).click()
    await expect(page.getByRole('button', { name: 'Expand sidebar' })).toBeVisible()

    await page.reload()
    await expect(page.getByRole('button', { name: 'Expand sidebar' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Collapse sidebar' })).toHaveCount(0)

    await page.getByRole('button', { name: 'Expand sidebar' }).click()
    await expect(page.getByRole('button', { name: 'Collapse sidebar' })).toBeVisible()
  })
})

test.describe('Sidebar — icon rail (1024–1199px)', () => {
  test.use({ viewport: { width: 1100, height: 800 } })

  test('the rail reaches search, the Organiser and Notifications', async ({ page }) => {
    await registerUser(page, 'Robin')
    await completeOnboarding(page)

    await page.goto('/house')
    await page.getByRole('button', { name: /^Search \(/ }).click()
    await expect(page.getByRole('dialog', { name: 'Search' }).getByRole('searchbox')).toBeFocused()
    await page.keyboard.press('Escape')

    await page.getByRole('button', { name: 'Open organiser' }).click()
    await expect(page.getByRole('dialog', { name: 'Organiser' })).toBeVisible()
    await page.keyboard.press('Escape')

    await page.getByRole('button', { name: /^Notifications/ }).click()
    await expect(page.getByRole('dialog', { name: 'Notifications' })).toBeVisible()
  })

  test('⌘K / Ctrl+K focuses a visible search box on the rail', async ({ page }) => {
    await registerUser(page, 'Robin')
    await completeOnboarding(page)

    await page.goto('/house')
    // The shortcut listens only once House has registered its search scope.
    await expect(page.getByRole('button', { name: /^Search \(/ })).toBeEnabled()
    await page.keyboard.press('ControlOrMeta+k')
    const searchbox = page.getByRole('dialog', { name: 'Search' }).getByRole('searchbox')
    await expect(searchbox).toBeVisible()
    await expect(searchbox).toBeFocused()
  })
})

test.describe('Minimum width (below 1024px)', () => {
  test.use({ viewport: { width: 1000, height: 800 } })

  test('the notice replaces the app, and widening brings the app back without a reload', async ({ page }) => {
    await page.goto('/login')
    await expect(page.getByRole('heading', { name: 'Rootine is made for bigger screens.' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Log in' })).toBeHidden()

    await page.setViewportSize({ width: 1100, height: 800 })
    await expect(page.getByRole('heading', { name: 'Rootine is made for bigger screens.' })).toBeHidden()
    await expect(page.getByRole('button', { name: 'Log in' })).toBeVisible()
  })
})
