import { expect } from '@playwright/test'
import { completeOnboarding, registerUser } from '../helpers/onboarding'
import { test } from '../helpers/test'

test.describe('Organiser drawer', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('away from Today it carries the weather, visit streak and goals cards', async ({ page }) => {
    await registerUser(page, 'Organiser Tester')
    await completeOnboarding(page)
    await page.goto('/house')

    await page.getByRole('button', { name: 'Open organiser' }).first().click()
    const drawer = page.getByRole('dialog', { name: 'Organiser' })
    await expect(drawer).toBeVisible()

    // The weather is the stubbed forecast (helpers/test.ts).
    await expect(drawer.getByRole('heading', { name: 'Weather' })).toBeVisible()
    await expect(drawer.getByText('Overcast').first()).toBeVisible()
    await expect(drawer.getByRole('heading', { name: 'Visit streak' })).toBeVisible()
    await expect(drawer.getByRole('heading', { name: 'Goals' })).toBeVisible()
    await expect(drawer.getByText('Goals coming soon')).toBeVisible()
  })

  test('on Today it holds only goals, since weather and streak are on the page', async ({ page }) => {
    await registerUser(page, 'Organiser Tester')
    await completeOnboarding(page)

    await page.getByRole('button', { name: 'Open organiser' }).first().click()
    const drawer = page.getByRole('dialog', { name: 'Organiser' })
    await expect(drawer.getByText('Goals coming soon')).toBeVisible()
    await expect(drawer.getByRole('heading', { name: 'Weather' })).toHaveCount(0)
    await expect(drawer.getByRole('heading', { name: 'Visit streak' })).toHaveCount(0)
  })

  test('closes on Escape', async ({ page }) => {
    await registerUser(page, 'Organiser Tester')
    await completeOnboarding(page)

    await page.getByRole('button', { name: 'Open organiser' }).first().click()
    const drawer = page.getByRole('dialog', { name: 'Organiser' })
    await expect(drawer).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(drawer).toBeHidden()
  })
})
