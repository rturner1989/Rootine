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

  test("Tab goes room by room, each room's actions then its plants, then the plot and the move buttons", async ({
    page,
  }) => {
    const { email } = await registerUser(page, 'Robin')
    await completeOnboarding(page, { spaces: ['Living Room'] })
    furnish(email)
    test.skip(!(await hasWebGL2(page)), "This browser gives no WebGL2, so the house can't be drawn here")

    await page.goto('/?view=house')
    await expect(page.locator('canvas[data-drawn]')).toBeVisible({ timeout: 15_000 })
    await page.getByRole('link', { name: 'Skip the drawing: list rooms and plants' }).focus()

    const names: string[] = []
    for (let stop = 0; stop < 20; stop++) {
      await page.keyboard.press('Tab')
      const name = await page.evaluate(
        () => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent ?? '',
      )
      names.push(name.trim())
      if (name === 'Turn left') break
    }
    const roomOrder = names.filter((name) => name.startsWith('Add a plant to ')).map((name) => name.slice(15))
    expect(roomOrder).toEqual(['Living Room', 'Study', 'Garden'])
    for (const room of roomOrder) {
      const at = names.indexOf(`Add a plant to ${room}`)
      expect(names[at + 1]).toBe(`${room} actions`)
      expect(names[at + 2]).toMatch(/^(Plant|Nameless|Add a plant to )/)
    }
    expect(names.slice(-2)).toEqual(['Add a space', 'Turn left'])

    const firstRoom = page.getByRole('group', { name: /^Living Room, \d+ plants? needs? care$/ })
    await firstRoom.getByRole('button').first().focus()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\?view=house&plant_id=\d+$/)

    await page.goBack()
    await expect(page.getByRole('button', { name: 'Back to the house' })).toHaveCount(0)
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

  test("a room's menu works by keyboard: Cancel returns to it, and archiving an empty room sends focus to the heading", async ({
    page,
  }) => {
    const { email } = await registerUser(page, 'Robin')
    await completeOnboarding(page, { spaces: ['Living Room'] })
    furnish(email)
    runRails(`User.find_by!(email: '${email}').spaces.create!(name: 'Hall', icon: 'hallway')`)
    test.skip(!(await hasWebGL2(page)), "This browser gives no WebGL2, so the house can't be drawn here")

    await page.goto('/?view=house')
    await expect(page.locator('canvas[data-drawn]')).toBeVisible({ timeout: 15_000 })
    const hallMenu = page.getByRole('button', { name: 'Hall actions' })
    await hallMenu.focus()
    await page.keyboard.press('Enter')
    await page.getByRole('menuitem', { name: 'Edit space' }).press('Enter')
    await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click()
    await expect(hallMenu).toBeFocused()

    await page.keyboard.press('Enter')
    await page.getByRole('menuitem', { name: 'Archive space' }).press('Enter')
    await expect(page.getByText('Hall archived')).toBeVisible()
    await expect(hallMenu).toHaveCount(0)
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  })

  test('a plant comes forward and back by keyboard, its care logged in place, and the address keeps it', async ({
    page,
  }) => {
    const { email } = await registerUser(page, 'Robin')
    await completeOnboarding(page, { spaces: ['Living Room', 'Kitchen'] })
    furnish(email)
    test.skip(!(await hasWebGL2(page)), "This browser gives no WebGL2, so the house can't be drawn here")
    await page.goto('/?view=house')
    await expect(page.locator('canvas[data-drawn]')).toBeVisible({ timeout: 15_000 })

    await page.getByRole('button', { name: /^Plant 00,/ }).focus()
    await page.keyboard.press('Enter')
    const quickLook = page.getByRole('region', { name: 'Plant 00' })
    await expect(quickLook.getByRole('heading', { name: 'Plant 00' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Back to the house' })).toBeFocused()
    await expect(page).toHaveURL(/plant_id=\d+/)

    await quickLook.getByRole('button', { name: /^Water Plant 00/ }).click()
    await expect(quickLook.getByRole('button', { name: 'Watered Plant 00' })).toHaveAttribute('aria-disabled', 'true')

    await page.reload()
    await expect(page.getByRole('region', { name: 'Plant 00' })).toBeVisible({ timeout: 15_000 })
    await page.keyboard.press('Tab')
    await page.getByRole('button', { name: 'Back to the house' }).click()
    await expect(page).toHaveURL(/\?view=house$/)
    await expect(page.getByRole('region', { name: 'Plant 00' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /^Plant 00,/ })).toHaveCount(0)
  })

  test("a room's +n more opens its list in place, and back from a plant returns to its row", async ({ page }) => {
    const { email } = await registerUser(page, 'Robin')
    await completeOnboarding(page, { spaces: ['Living Room'] })
    runRails(`
user = User.find_by!(email: '${email}')
room = user.spaces.first
8.times { |plant| room.plants.create!(nickname: "Crowd #{plant}", species: Species.first) }
room.plants.update_all(last_watered_at: 60.days.ago)
`)
    test.skip(!(await hasWebGL2(page)), "This browser gives no WebGL2, so the house can't be drawn here")
    await page.goto('/?view=house')
    await expect(page.locator('canvas[data-drawn]')).toBeVisible({ timeout: 15_000 })

    await page.getByRole('button', { name: 'Show the 3 more in Living Room' }).click()
    const list = page.getByRole('region', { name: '3 more in Living Room' })
    await expect(list.getByRole('button')).toHaveCount(3)
    const firstRow = list.getByRole('button').first()
    const firstName = (await firstRow.locator('span').first().textContent()) ?? ''
    await firstRow.click()
    await expect(page.getByRole('heading', { name: firstName })).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(list.getByRole('button', { name: new RegExp(`^${firstName}`) })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('button', { name: 'Show the 3 more in Living Room' })).toBeFocused()
  })
})
