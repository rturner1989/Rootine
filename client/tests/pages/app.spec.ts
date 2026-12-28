import { expect } from '@playwright/test'
import { completeOnboarding, registerUser } from '../helpers/onboarding'
import { test } from '../helpers/test'

test('app loads and shows login or content', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('#root')).toBeVisible()
})

test('404 page shows for unknown routes', async ({ page }) => {
  await page.goto('/something')
  await expect(page.locator('text=404')).toBeVisible()
})

// The second reload lands while the first load's session restore is still
// waiting on POST /token, so the browser aborts that request. Losing the
// restore must not cost the session: the next load still tries the cookie.
test('two quick reloads keep the user signed in', async ({ page }) => {
  await registerUser(page, 'Reload User')
  await completeOnboarding(page)

  await page.reload()
  await page.reload()

  await expect(page.getByRole('navigation', { name: 'Primary' })).toBeVisible()
  await expect(page).toHaveURL('/')
})

test('the skip link stays hidden until keyboard focus, then takes you to the page', async ({ page }) => {
  await registerUser(page, 'Skip User')
  await completeOnboarding(page)

  const skipLink = page.getByRole('link', { name: 'Skip to main content' })
  await expect(skipLink).toHaveCSS('opacity', '0')

  await page.locator('body').focus()
  await page.keyboard.press('Tab')
  await expect(skipLink).toBeFocused()
  await expect(skipLink).toHaveCSS('opacity', '1')

  await page.keyboard.press('Enter')
  await expect(page.locator('#main-content')).toBeFocused()
})
