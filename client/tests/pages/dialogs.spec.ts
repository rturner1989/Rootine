import { expect, type Locator, type Page } from '@playwright/test'
import { completeOnboarding, registerUser } from '../helpers/onboarding'
import { runRails } from '../helpers/rails'
import { test } from '../helpers/test'

type HeightWindow = Window & { dialogHeights?: number[] }

// Reads the dialog's height on every frame from before the click until it has
// long finished opening. offsetHeight leaves out the card's scale.
async function heightsWhileOpening(page: Page, opener: Locator): Promise<number[]> {
  await page.evaluate(() => {
    const heights: number[] = []
    const read = () => {
      const dialog = document.querySelector<HTMLElement>('[role="dialog"]')
      if (dialog) heights.push(dialog.offsetHeight)
      if (heights.length < 45) requestAnimationFrame(read)
      else (window as HeightWindow).dialogHeights = heights
    }
    requestAnimationFrame(read)
  })
  await opener.click()
  await page.waitForFunction(() => (window as HeightWindow).dialogHeights)
  const heights = await page.evaluate(() => {
    const read = (window as HeightWindow).dialogHeights ?? []
    delete (window as HeightWindow).dialogHeights
    return read
  })
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  return [...new Set(heights)]
}

test('a dialog opens at its full height and holds it', async ({ page }) => {
  const { email } = await registerUser(page)
  await completeOnboarding(page)
  runRails(`User.find_by!(email: '${email}').spaces.first.plants.create!(nickname: 'Fern', species: Species.first!)`)
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Fern actions' })).toBeVisible()
  await page.waitForLoadState('networkidle')

  const addSpace = page.getByRole('button', { name: 'Add a space' }).first()
  expect(await heightsWhileOpening(page, addSpace), 'Add a space').toHaveLength(1)

  const search = page.getByRole('button', { name: /^Search plants/ })
  expect(await heightsWhileOpening(page, search), 'Search').toHaveLength(1)

  for (const entry of ['Edit plant', 'Delete plant']) {
    await page.getByRole('button', { name: 'Fern actions' }).click()
    const item = page.getByRole('menuitem', { name: entry })
    expect(await heightsWhileOpening(page, item), entry).toHaveLength(1)
  }
})
