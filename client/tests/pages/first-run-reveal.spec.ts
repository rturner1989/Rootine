import { expect } from '@playwright/test'
import { expectArrival } from '../helpers/arrival'
import { openFromMenu } from '../helpers/menu'
import { completeOnboarding, registerUser } from '../helpers/onboarding'
import { test } from '../helpers/test'

const STORAGE_KEY = 'plantcare_tour_pending'

test.describe('First-run wizard → Home reveal', () => {
  test('reveal fires exactly once per signup: welcome toast + cleared flag', async ({ page }) => {
    const { email, password } = await registerUser(page, 'Reveal User')
    await completeOnboarding(page)

    await expect(page.getByText(/Welcome, Reveal/i)).toBeVisible()
    const flag = await page.evaluate((key) => window.localStorage.getItem(key), STORAGE_KEY)
    expect(flag).toBeNull()

    await page.reload()
    await expect(page).toHaveURL('/')
    await expect(page.getByText(/Welcome, Reveal/i)).toHaveCount(0)

    await openFromMenu(page, 'Find a plant')
    await expectArrival(page, /\/encyclopedia$/)
    await openFromMenu(page, 'Home')
    await expect(page).toHaveURL('/')
    await expect(page.getByText(/Welcome, Reveal/i)).toHaveCount(0)

    await page.goto('/')
    await openFromMenu(page, 'Log out')
    await page.waitForURL('/login')
    await page.getByLabel('Email').fill(email)
    await page.getByRole('textbox', { name: 'Password', exact: true }).fill(password)
    await page.getByRole('button', { name: /Log in/i }).click()
    await page.waitForURL('/')
    await expect(page.getByText(/Welcome, Reveal/i)).toHaveCount(0)
  })
})
