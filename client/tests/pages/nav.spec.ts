import { expect } from '@playwright/test'
import { openFromMenu } from '../helpers/menu'
import { completeOnboarding, registerUser } from '../helpers/onboarding'
import { test } from '../helpers/test'

test.describe('Top bar', () => {
  test('the menu and the bar reach every page', async ({ page }) => {
    await registerUser(page, 'Robin')
    await completeOnboarding(page)

    await openFromMenu(page, 'House')
    await expect(page).toHaveURL(/\/house$/)

    const journal = page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Journal' })
    await journal.click()
    await expect(page).toHaveURL(/\/journal$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Everything that has happened' })).toBeVisible()
    await expect(journal).toHaveAttribute('aria-current', 'page')

    await openFromMenu(page, 'Find a plant')
    await expect(page).toHaveURL(/\/encyclopedia$/)
    await expect(journal).not.toHaveAttribute('aria-current')

    await openFromMenu(page, 'Me')
    await expect(page).toHaveURL(/\/me$/)

    await openFromMenu(page, 'Home')
    await expect(page).toHaveURL(/\/$/)

    await page.getByRole('button', { name: /^Notifications/ }).click()
    await expect(page.getByRole('dialog', { name: 'Notifications' })).toBeVisible()
  })

  test('the keyboard opens the menu, follows a link, and backs out with Escape', async ({ page }) => {
    await registerUser(page, 'Robin')
    await completeOnboarding(page)
    const trigger = page.getByRole('button', { name: 'Menu', exact: true })

    await trigger.focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('menuitem', { name: 'Home' })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('menu')).toHaveCount(0)
    await expect(trigger).toBeFocused()

    await page.keyboard.press('Enter')
    await expect(page.getByRole('menuitem', { name: 'Home' })).toBeFocused()
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/house$/)
    await expect(page.getByRole('main')).toBeFocused()
  })

  test('Back after logging out does not show the app', async ({ page }) => {
    await registerUser(page, 'Robin')
    await completeOnboarding(page)
    await openFromMenu(page, 'House')
    await expect(page).toHaveURL(/\/house$/)

    await openFromMenu(page, 'Log out')
    await expect(page).toHaveURL(/\/login$/)
    await page.goBack()

    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByRole('button', { name: 'Menu', exact: true })).toHaveCount(0)
  })

  test('the v1 /discover route is gone — visiting it shows the 404 page', async ({ page }) => {
    await registerUser(page, 'Robin')
    await completeOnboarding(page)

    await page.goto('/discover')
    await expect(page.locator('text=404')).toBeVisible()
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
