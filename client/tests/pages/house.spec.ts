import { expect } from '@playwright/test'
import { completeOnboarding, registerUser } from '../helpers/onboarding'
import { runRails } from '../helpers/rails'
import { test } from '../helpers/test'
import { hasWebGL2 } from '../helpers/webgl'

// Four rooms, a few plants each, one with no species.
function furnish(email: string): void {
  runRails(`
user = User.find_by!(email: '${email}')
user.spaces.create!(name: 'Study', icon: 'desk')
user.spaces.create!(name: 'Garden', icon: 'garden_bed', category: 'outdoor')
user.spaces.each_with_index do |space, index|
  2.times { |plant| space.plants.create!(nickname: "Plant #{index}#{plant}", species: Species.offset(plant).first) }
end
user.spaces.first.plants.create!(nickname: 'Nameless')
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
})
