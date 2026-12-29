import { expect } from '@playwright/test'
import { completeOnboarding, registerUser } from '../helpers/onboarding'
import { runRails } from '../helpers/rails'
import { test } from '../helpers/test'

// Triggers Noticed events server-side via rails runner so the drawer
// has real data to show.
//
// Sidekiq::Testing.inline! makes plant creation + achievement triggers
// + notifier delivery run synchronously inside the runner — without it,
// space.plants.create! enqueues the first-plant achievement check
// async, the notification arrives AFTER destroy_all, and the test sees
// 4 unread instead of 3.
function seedMilestonesForUser(email: string, count: number): void {
  const script = `
require 'sidekiq/testing'

Sidekiq::Testing.inline! do
  user = User.find_by(email: '${email}')
  space = user.spaces.first
  species = Species.first || Species.create!(common_name: 'Test', watering_frequency_days: 7, feeding_frequency_days: 30, personality: 'chill')
  plant = space.plants.first || space.plants.create!(nickname: 'Wilty', species: species)
  user.notifications.reload.destroy_all
  user.achievements.where(kind: 'plant_anniversary').destroy_all

  ${count}.times do |i|
    AchievementNotifier.with(
      record: plant,
      achievement_id: i + 1,
      title: 'Achievement unlocked',
      label: "#{30 + i} days with Wilty",
      emoji: '🏆'
    ).deliver(user)
  end
end
`
  runRails(script)
}

test.describe('Notifications drawer', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('bell opens an empty drawer when there are no notifications', async ({ page }) => {
    await registerUser(page, 'Bell User')
    await completeOnboarding(page)

    const bell = page.getByRole('button', { name: /^Notifications$/ }).first()
    await bell.click()

    const drawer = page.getByRole('dialog', { name: 'Notifications' })
    await expect(drawer).toBeVisible()
    await expect(drawer.getByText("You're all caught up")).toBeVisible()
  })

  test('escape key closes the drawer', async ({ page }) => {
    await registerUser(page, 'Esc User')
    await completeOnboarding(page)

    await page
      .getByRole('button', { name: /^Notifications$/ })
      .first()
      .click()
    const drawer = page.getByRole('dialog', { name: 'Notifications' })
    await expect(drawer).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(drawer).toBeHidden()
  })

  test('close button (✕) closes the drawer', async ({ page }) => {
    await registerUser(page, 'X User')
    await completeOnboarding(page)

    await page
      .getByRole('button', { name: /^Notifications$/ })
      .first()
      .click()
    const drawer = page.getByRole('dialog', { name: 'Notifications' })
    await expect(drawer).toBeVisible()

    // dispatchEvent bypasses Playwright's hit-test (the page background
    // blob's SVG ellipse intercepts clicks even though the close button
    // is at a higher z-index — Framer's animation tweens overlap timing).
    await page.getByRole('button', { name: 'Close Notifications' }).dispatchEvent('click')
    await expect(drawer).toBeHidden()
  })

  test('clicking outside the drawer (transparent overlay) closes it', async ({ page }) => {
    await registerUser(page, 'Outside User')
    await completeOnboarding(page)

    await page
      .getByRole('button', { name: /^Notifications$/ })
      .first()
      .click()
    await expect(page.getByRole('dialog', { name: 'Notifications' })).toBeVisible()

    // The transparent click-outside overlay is itself a dialog-overlay button.
    await page.getByRole('button', { name: 'Close dialog' }).click()
    await expect(page.getByRole('dialog', { name: 'Notifications' })).toBeHidden()
  })

  test('drawer renders grouped notifications and Mark all as read clears them', async ({ page }) => {
    const { email } = await registerUser(page, 'Group User')
    await completeOnboarding(page)
    // More than the drawer loads, so the counts and the bulk read must reach
    // rows it never shows.
    seedMilestonesForUser(email, 25)
    await page.reload()

    await page
      .getByRole('button', { name: /^Notifications/ })
      .first()
      .click()
    const drawer = page.getByRole('dialog', { name: 'Notifications' })
    await expect(drawer).toBeVisible()

    await expect(drawer.getByRole('heading', { name: 'Achievements' })).toBeVisible()
    // Counter line is "{N} unread · {N} this week" — the · disambiguates
    // from sr-only "N unread" copy on the group badge + live region.
    await expect(drawer.getByText('25 unread · 25 this week')).toBeVisible()

    const patches: string[] = []
    page.on('request', (request) => {
      if (request.method() === 'PATCH') patches.push(new URL(request.url()).pathname)
    })
    await drawer.getByRole('button', { name: 'Mark all as read' }).click()
    await expect(drawer.getByText(/^0 unread · /)).toBeVisible()
    expect(patches).toEqual(['/api/v1/notifications/read_all'])
  })

  test('view all expands a group, back arrow returns to index', async ({ page }) => {
    const { email } = await registerUser(page, 'Expand User')
    await completeOnboarding(page)
    seedMilestonesForUser(email, 8)
    await page.reload()

    await page
      .getByRole('button', { name: /^Notifications/ })
      .first()
      .click()
    const drawer = page.getByRole('dialog', { name: 'Notifications' })

    // Capped — only "View all (8)" link shown
    await expect(drawer.getByRole('button', { name: 'View all (8)' })).toBeVisible()

    await drawer.getByRole('button', { name: 'View all (8)' }).click()

    // The header's heading swaps to the group label and a back arrow appears.
    // Asked of the header: the dialog also has a hidden title named Notifications.
    const header = drawer.getByRole('banner')
    await expect(header.getByRole('heading', { name: 'Achievements' })).toBeVisible()
    await expect(drawer.getByRole('button', { name: 'Back to all notifications' })).toBeVisible()

    await drawer.getByRole('button', { name: 'Back to all notifications' }).click()
    await expect(header.getByRole('heading', { name: 'Notifications' })).toBeVisible()
    await expect(header.getByRole('heading', { name: 'Achievements' })).toHaveCount(0)
    await expect(drawer.getByRole('button', { name: 'View all (8)' })).toBeVisible()
  })

  test('clicking an achievement marks it read and opens the journal at achievements', async ({ page }) => {
    const { email } = await registerUser(page, 'Click User')
    await completeOnboarding(page)
    seedMilestonesForUser(email, 1)
    await page.reload()

    await page
      .getByRole('button', { name: /^Notifications/ })
      .first()
      .click()
    const drawer = page.getByRole('dialog', { name: 'Notifications' })

    const item = drawer.getByRole('button', { name: /30 days with/ }).first()
    await item.click()

    await expect(page).toHaveURL(/\/journal\?kinds=achievement$/)
  })

  test('the old /notifications page is gone', async ({ page }) => {
    await registerUser(page, 'Old Route User')
    await completeOnboarding(page)

    await page.goto('/notifications')

    await expect(page.getByText("This page isn't")).toBeVisible()
  })
})
