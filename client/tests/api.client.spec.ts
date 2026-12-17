import { expect } from '@playwright/test'
import { test } from './helpers/test'

test('api client module loads on the page', async ({ page }) => {
  await page.goto('/')
  // Verify the app loads without import errors from the api client
  await expect(page.locator('#root')).toBeVisible()
})
