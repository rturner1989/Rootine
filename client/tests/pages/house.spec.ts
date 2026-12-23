import { expect, type Page } from '@playwright/test'
import { openFromMenu } from '../helpers/menu'
import { completeOnboarding, registerUser } from '../helpers/onboarding'
import { test } from '../helpers/test'

async function registerAndOnboard(
  page: Page,
  { spaces = ['Living Room', 'Kitchen'] }: { spaces?: string[] } = {},
): Promise<void> {
  await registerUser(page, 'House Tester')
  await completeOnboarding(page, { spaces })
}

test.describe('House screen', () => {
  test('renders the v2 header and the seeded rooms grid', async ({ page }) => {
    await registerAndOnboard(page)
    await page.goto('/house')

    await expect(page.getByRole('heading', { level: 1, name: /Browse your plants/i })).toBeVisible()

    const viewGroup = page.getByRole('radiogroup', { name: 'View as' })
    const roomsRadio = viewGroup.getByRole('radio', { name: /Rooms/ })
    const habitatRadio = viewGroup.getByRole('radio', { name: /Habitat/ })

    await expect(roomsRadio).toBeChecked()
    await expect(habitatRadio).toBeDisabled()

    await expect(page.getByText('Living Room', { exact: true })).toBeVisible()
    await expect(page.getByText('Kitchen', { exact: true })).toBeVisible()
  })

  test('Add-a-space tile opens the wizard and creating shows the new room card', async ({ page }) => {
    await registerAndOnboard(page)
    await page.goto('/house')

    await page
      .getByRole('button', { name: /Add a space/i })
      .first()
      .click()

    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    // Step 1 — identity.
    await dialog.getByLabel('Name').fill('Sunroom')
    await dialog.getByRole('button', { name: /Continue/ }).click()
    // Step 2 — environment → create.
    await dialog.getByRole('button', { name: 'Add space' }).click()
    // Completion screen → close via Done.
    await expect(dialog.getByText(/Sunroom added/)).toBeVisible()
    await dialog.getByRole('button', { name: 'Done' }).click()

    await expect(page.getByText('Sunroom', { exact: true })).toBeVisible()
  })

  test('view toggle switches to list view and shows accordion summaries', async ({ page }) => {
    await registerAndOnboard(page)
    await page.goto('/house')

    const viewGroup = page.getByRole('radiogroup', { name: 'View as' })
    await viewGroup.getByText('List', { exact: true }).click()

    await expect(page).toHaveURL(/[?&]view=list/)
    await expect(page.getByRole('button', { name: /Living Room.*plants?/i })).toBeVisible()
  })

  test('a stored List choice opens the list, and the toggle still switches back to Rooms', async ({ page }) => {
    await registerAndOnboard(page)
    await page.evaluate(() => sessionStorage.setItem('house.view', 'list'))
    await openFromMenu(page, 'House')

    await expect(page).toHaveURL(/\/house\?view=list$/)
    const viewGroup = page.getByRole('radiogroup', { name: 'View as' })
    await expect(viewGroup.getByRole('radio', { name: /List/ })).toBeChecked()

    await viewGroup.getByText('Rooms', { exact: true }).click()
    await expect(viewGroup.getByRole('radio', { name: /Rooms/ })).toBeChecked()
    await expect(page).toHaveURL(/\/house$/)

    await viewGroup.getByText('List', { exact: true }).click()
    await expect(viewGroup.getByRole('radio', { name: /List/ })).toBeChecked()
    await expect(page).toHaveURL(/\/house\?view=list$/)
  })

  test('unauthenticated visit redirects to login', async ({ page }) => {
    await page.goto('/house')
    await expect(page).toHaveURL(/\/login$/)
  })

  test('a dialog taller than the window scrolls its body and keeps its buttons in reach', async ({ page }) => {
    await registerUser(page)
    await completeOnboarding(page, { spaces: ['Living Room'] })
    await page.setViewportSize({ width: 1280, height: 420 })
    await page.goto('/house')

    await page.getByRole('button', { name: 'Living Room actions' }).click()
    await page.getByRole('menuitem', { name: 'Edit space' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('button', { name: 'Save' })).toBeInViewport({ ratio: 1 })
    await expect(dialog.getByRole('button', { name: /^Close/ })).toBeInViewport({ ratio: 1 })
    const box = await dialog.boundingBox()
    expect(box?.y).toBeGreaterThanOrEqual(0)
  })

  test('focus returns to the menu button after search opened over its menu', async ({ page }) => {
    await registerUser(page)
    await completeOnboarding(page, { spaces: ['Living Room'] })
    await page.goto('/house')
    const trigger = page.getByRole('button', { name: 'Living Room actions' })
    const firstItem = page.getByRole('menuitem').first()

    await trigger.click()
    await expect(firstItem).toBeFocused()
    await page.keyboard.press('ControlOrMeta+k')
    await expect(page.getByRole('combobox')).toBeFocused()
    await expect(page.getByRole('menu')).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(trigger).toBeFocused()
  })

  test('a dialog whose content cannot shrink scrolls as a whole in a short window', async ({ page }) => {
    await registerUser(page)
    await completeOnboarding(page, { spaces: ['Living Room'] })
    await page.setViewportSize({ width: 1280, height: 260 })
    await page.goto('/me')

    await page.getByRole('button', { name: /change password/i }).click()
    const save = page.getByRole('dialog').getByRole('button', { name: /^(Save|Update|Change)/ })
    await expect(save).not.toBeInViewport()
    await save.focus()
    await expect(save).toBeInViewport({ ratio: 1 })
  })
})
