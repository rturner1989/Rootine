import { expect } from '@playwright/test'
import { completeOnboarding, registerUser } from '../helpers/onboarding'
import { runRails } from '../helpers/rails'
import { test } from '../helpers/test'
import { hasWebGL2 } from '../helpers/webgl'

// Four rooms, a few plants each, one with no species, every one due a watering:
// the house draws only plants that need care.
function furnish(email: string): void {
  runRails(`
user = User.find_by!(email: '${email}')
user.spaces.create!(name: 'Study', icon: 'desk')
user.spaces.create!(name: 'Garden', icon: 'garden_bed', category: 'outdoor')
user.spaces.each_with_index do |space, index|
  2.times { |plant| space.plants.create!(nickname: "Plant #{index}#{plant}", species: Species.offset(plant).first) }
end
user.spaces.first.plants.create!(nickname: 'Nameless')
Plant.where(space_id: user.spaces.select(:id)).update_all(last_watered_at: 60.days.ago)
`)
}

test.describe('The house', () => {
  test('draws its first frame behind ?view=house, and only there', async ({ page }) => {
    const { email } = await registerUser(page, 'Robin')
    await completeOnboarding(page, { spaces: ['Living Room', 'Kitchen'] })
    furnish(email)
    test.skip(!(await hasWebGL2(page)), "This browser gives no WebGL2, so the house can't be drawn here")

    await page.goto('/')
    await expect(page.getByRole('region', { name: 'Living Room' })).toBeVisible()
    await expect(page.getByRole('img', { name: 'Your house' })).toHaveCount(0)

    await page.goto('/?view=house')
    await expect(page.locator('canvas[data-drawn]')).toBeVisible({ timeout: 15_000 })
    await expect(page.getByRole('img', { name: 'Your house' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Living Room' })).toHaveCount(0)
  })

  test('the skip link follows the cards, and lands on the list with focus on the heading', async ({ page }) => {
    const { email } = await registerUser(page, 'Robin')
    await completeOnboarding(page, { spaces: ['Living Room'] })
    furnish(email)
    test.skip(!(await hasWebGL2(page)), "This browser gives no WebGL2, so the house can't be drawn here")

    await page.goto('/?view=house')
    await expect(page.locator('canvas[data-drawn]')).toBeVisible({ timeout: 15_000 })
    const cards = page.getByRole('complementary', { name: 'This week and milestones' })
    await cards.getByRole('link').or(cards.getByRole('button')).last().focus()
    await page.keyboard.press('Tab')

    const skip = page.getByRole('link', { name: 'Skip the drawing: list rooms and plants' })
    await expect(skip).toBeFocused()
    await expect(skip).toBeVisible()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL('/')
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
    await expect(page.getByRole('region', { name: 'Living Room' })).toBeVisible()
  })

  test('Tab goes room by room through the plants to the move buttons, and Enter opens a plant', async ({ page }) => {
    const { email } = await registerUser(page, 'Robin')
    await completeOnboarding(page, { spaces: ['Living Room'] })
    furnish(email)
    test.skip(!(await hasWebGL2(page)), "This browser gives no WebGL2, so the house can't be drawn here")

    await page.goto('/?view=house')
    await expect(page.locator('canvas[data-drawn]')).toBeVisible({ timeout: 15_000 })
    await page.getByRole('link', { name: 'Skip the drawing: list rooms and plants' }).focus()

    const firstRoom = page.getByRole('group', { name: /^Living Room, \d+ plants? needs? care$/ })
    await page.keyboard.press('Tab')
    await expect(firstRoom.getByRole('button').first()).toBeFocused()

    const plantButtons = page.locator('[role=group]:not([aria-label="Move the house"]) button')
    const count = await plantButtons.count()
    for (let index = 1; index < count; index++) await page.keyboard.press('Tab')
    await page.keyboard.press('Tab')
    await expect(
      page.getByRole('group', { name: 'Move the house' }).getByRole('button', { name: 'Turn left' }),
    ).toBeFocused()

    await firstRoom.getByRole('button').first().focus()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/plants\/\d+$/)

    await page.goBack()
    await expect(page.locator('canvas[data-drawn]')).toBeVisible({ timeout: 15_000 })
    await page.keyboard.press('ControlOrMeta+k')
    await expect(page.getByRole('dialog')).toBeVisible()
  })

  test('turns and tilts by its buttons, marks a limit and resets', async ({ page }) => {
    const { email } = await registerUser(page, 'Robin')
    await completeOnboarding(page, { spaces: ['Living Room'] })
    furnish(email)
    test.skip(!(await hasWebGL2(page)), "This browser gives no WebGL2, so the house can't be drawn here")

    await page.goto('/?view=house')
    await expect(page.locator('canvas[data-drawn]')).toBeVisible({ timeout: 15_000 })
    const move = page.getByRole('group', { name: 'Move the house' })
    const turnRight = move.getByRole('button', { name: 'Turn right' })
    for (let step = 0; step < 2; step++) await turnRight.click()
    await expect(turnRight).toHaveAttribute('aria-disabled', 'true')

    await move.getByRole('button', { name: 'Reset view' }).click()
    await expect(turnRight).not.toHaveAttribute('aria-disabled')
    await expect(move.getByRole('button', { name: 'Reset view' })).toHaveCount(0)
  })
})
