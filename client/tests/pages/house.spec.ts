import { expect, type Locator, type Page } from '@playwright/test'
import { expectArrival } from '../helpers/arrival'
import { openFromMenu } from '../helpers/menu'
import { completeOnboarding, registerUser, saveHomeView } from '../helpers/onboarding'
import { runRails } from '../helpers/rails'
import { test } from '../helpers/test'
import { hasWebGL2, withholdWebGL2 } from '../helpers/webgl'

// CI draws in software, where one house takes seconds and a slow run of these
// passes the usual 30.
test.describe.configure({ timeout: 60_000 })

// House saved, a Study and a Garden added to the rooms from onboarding, and a few
// plants in each, one with no species, every one due a watering: the house draws
// only plants that need care.
function furnish(email: string): void {
  runRails(`
user = User.find_by!(email: '${email}')
user.update!(home_view: 'house')
user.spaces.create!(name: 'Study', icon: 'desk')
user.spaces.create!(name: 'Garden', icon: 'garden_bed', category: 'outdoor')
user.spaces.order(:id).each_with_index do |space, index|
  2.times { |plant| space.plants.create!(nickname: "Plant #{index}#{plant}", species: Species.offset(plant).first) }
end
user.spaces.first.plants.create!(nickname: 'Nameless')
Plant.where(space_id: user.spaces.select(:id)).update_all(last_watered_at: 60.days.ago)
`)
}

async function moveInNobody(page: Page): Promise<void> {
  const { email } = await registerUser(page, 'Robin')
  await completeOnboarding(page, { spaces: ['Living Room'] })
  runRails(`User.find_by!(email: '${email}').tap { |user| user.update!(home_view: 'house') }.spaces.destroy_all`)
}

function savedHomeView(email: string): string {
  return runRails(`puts "saved=#{User.find_by!(email: '${email}').home_view}"`).match(/saved=(\w+)/)?.[1] ?? ''
}

// Why the list is standing in for the house someone saved.
function standInNotice(page: Page): Locator {
  return page.getByRole('status').filter({ hasText: 'Your home view is still set to House.' })
}

// A stem hangs from its callout, so each callout is painted over the ones above it.
async function expectCalloutsPaintedDownwards(page: Page): Promise<void> {
  await expect(async () => {
    const layers = await page.locator('.house-plant-label').evaluateAll((labels) =>
      labels
        .map((label) => ({ top: label.getBoundingClientRect().top, layer: Number(getComputedStyle(label).zIndex) }))
        .sort((first, second) => first.top - second.top || first.layer - second.layer)
        .map(({ layer }) => layer),
    )
    expect(layers.length).toBeGreaterThan(2)
    expect(new Set(layers).size).toBe(layers.length)
    expect(layers).toEqual([...layers].sort((first, second) => first - second))
  }).toPass({ timeout: 15_000 })
}

async function addFirstSpace(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: 'Add your first space' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Name').fill(name)
  await dialog.getByRole('button', { name: /Continue/ }).click()
  await dialog.getByRole('button', { name: 'Add space' }).click()
  await expect(dialog.getByText(`${name} added`)).toBeVisible()
}

test.describe('The house', () => {
  test('stands shut with no rooms, and opens for the first one once its dialog closes', async ({ page }) => {
    await moveInNobody(page)
    test.skip(!(await hasWebGL2(page)), "This browser gives no WebGL2, so the house can't be drawn here")
    await page.goto('/')
    await expect(page.locator('canvas[data-drawn="shut"]')).toBeVisible({ timeout: 15_000 })
    await expect(page.getByRole('heading', { level: 1, name: "Nobody's moved in yet" })).toBeVisible()

    await addFirstSpace(page, 'Sunroom')
    await expect(page.locator('canvas[data-drawn="shut"]')).toBeVisible()
    await page.getByRole('dialog').getByRole('button', { name: 'Done' }).click()

    await expect(page.locator('canvas[data-drawn="house"]')).toBeVisible({ timeout: 15_000 })
    await expect(page.getByRole('img', { name: 'Your house' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Add a plant to Sunroom' })).toBeFocused()
    await expect(page.getByRole('heading', { level: 1, name: "Nobody's moved in yet" })).toHaveCount(0)
  })

  test('any key finishes the opening at once', async ({ page }) => {
    await moveInNobody(page)
    test.skip(!(await hasWebGL2(page)), "This browser gives no WebGL2, so the house can't be drawn here")
    await page.goto('/')
    await expect(page.locator('canvas[data-drawn="shut"]')).toBeVisible({ timeout: 15_000 })
    await addFirstSpace(page, 'Sunroom')

    // Pressed from inside the page the moment the rooms start to arrive, which a
    // press sent from the test would miss: one room takes 750ms to open.
    const openedAfter = page.locator('canvas').evaluate(
      (canvas) =>
        new Promise<number>((resolve) => {
          let pressedAt = 0
          const observer = new MutationObserver(() => {
            if (!pressedAt && canvas.dataset.drawn === 'house') {
              pressedAt = performance.now()
              window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift' }))
            }
            if (!pressedAt || canvas.hasAttribute('aria-hidden')) return

            observer.disconnect()
            resolve(performance.now() - pressedAt)
          })
          observer.observe(canvas, { attributes: true })
        }),
    )
    await page.getByRole('dialog').getByRole('button', { name: 'Done' }).click()

    expect(await openedAfter).toBeLessThan(500)
  })

  test('is Home for someone who saved it, whatever the address calls it, and the list only when asked for', async ({
    page,
  }) => {
    const { email } = await registerUser(page, 'Robin')
    await completeOnboarding(page, { spaces: ['Living Room', 'Kitchen'] })
    furnish(email)
    test.skip(!(await hasWebGL2(page)), "This browser gives no WebGL2, so the house can't be drawn here")

    await page.goto('/?view=simple')
    await expect(page.getByRole('region', { name: 'Living Room' })).toBeVisible()
    await expect(page.getByRole('img', { name: 'Your house' })).toHaveCount(0)

    for (const address of ['/', `/?${new URLSearchParams({ view: 'house' })}`]) {
      await page.goto(address)
      await expect(page.locator('canvas[data-drawn="house"]')).toBeVisible({ timeout: 15_000 })
      await expect(page.getByRole('img', { name: 'Your house' })).toBeVisible()
      await expect(page.getByRole('region', { name: 'Living Room' })).toHaveCount(0)
    }
  })

  test('the skip link follows the cards, and lands on the list with focus on the heading', async ({ page }) => {
    const { email } = await registerUser(page, 'Robin')
    await completeOnboarding(page, { spaces: ['Living Room'] })
    furnish(email)
    test.skip(!(await hasWebGL2(page)), "This browser gives no WebGL2, so the house can't be drawn here")

    await page.goto('/')
    await expect(page.locator('canvas[data-drawn="house"]')).toBeVisible({ timeout: 15_000 })
    const cards = page.getByRole('complementary', { name: 'This week and milestones' })
    await cards.getByRole('link').or(cards.getByRole('button')).last().focus()
    await page.keyboard.press('Tab')

    const skip = page.getByRole('link', { name: 'Skip the drawing: list rooms and plants' })
    await expect(skip).toBeFocused()
    await expect(skip).toBeVisible()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL('/?view=simple')
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
    await expect(page.getByRole('region', { name: 'Living Room' })).toBeVisible()
  })

  test("Tab goes room by room, each room's name and actions then its plants, then the plot and the move buttons", async ({
    page,
  }) => {
    const { email } = await registerUser(page, 'Robin')
    await completeOnboarding(page, { spaces: ['Living Room'] })
    furnish(email)
    test.skip(!(await hasWebGL2(page)), "This browser gives no WebGL2, so the house can't be drawn here")

    await page.goto('/')
    await expect(page.locator('canvas[data-drawn="house"]')).toBeVisible({ timeout: 15_000 })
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
      expect(names[at - 1]).toMatch(new RegExp(`^Open ${room}, `))
      expect(names[at + 1]).toBe(`${room} actions`)
      expect(names[at + 2]).toMatch(/^(Plant|Nameless|Open )/)
    }
    expect(names.slice(-2)).toEqual(['Add a space', 'Turn left'])

    const firstRoom = page.getByRole('group', { name: /^Living Room, \d+ plants? needs? care$/ })
    await firstRoom.getByRole('button').first().focus()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/plants\/\d+\/summary$/)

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

    await page.goto('/')
    await expect(page.locator('canvas[data-drawn="house"]')).toBeVisible({ timeout: 15_000 })
    await expectCalloutsPaintedDownwards(page)
    const move = page.getByRole('group', { name: 'Move the house' })
    const turnRight = move.getByRole('button', { name: 'Turn right' })
    for (let step = 0; step < 2; step++) await turnRight.click()
    await expect(turnRight).toHaveAttribute('aria-disabled', 'true')
    await expectCalloutsPaintedDownwards(page)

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

    await page.goto('/')
    await expect(page.locator('canvas[data-drawn="house"]')).toBeVisible({ timeout: 15_000 })
    const hallMenu = page.getByRole('button', { name: 'Hall actions' })
    await hallMenu.focus()
    await page.keyboard.press('Enter')
    await page.getByRole('menuitem', { name: 'Edit space' }).press('Enter')
    await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click()
    await expect(hallMenu).toBeFocused()

    // The menu puts focus on its first item a frame after opening.
    await page.keyboard.press('Enter')
    await expect(page.getByRole('menuitem', { name: 'Edit space' })).toBeFocused()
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
    await page.goto('/')
    await expect(page.locator('canvas[data-drawn="house"]')).toBeVisible({ timeout: 15_000 })

    await page.getByRole('button', { name: /^Plant 00,/ }).focus()
    await page.keyboard.press('Enter')
    const quickLook = page.getByRole('region', { name: 'Plant 00' })
    await expect(quickLook.getByRole('heading', { name: 'Plant 00' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Back to the house' })).toBeFocused()
    await expect(page).toHaveURL(/\/plants\/\d+\/summary$/)

    await quickLook.getByRole('button', { name: /^Water Plant 00/ }).click()
    await expect(quickLook.getByRole('button', { name: 'Watered Plant 00' })).toHaveAttribute('aria-disabled', 'true')

    await page.reload()
    await expect(page.getByRole('region', { name: 'Plant 00' })).toBeVisible({ timeout: 15_000 })
    await page.keyboard.press('Tab')
    await page.getByRole('button', { name: 'Back to the house' }).click()
    await expect(page).toHaveURL('/')
    await expect(page.getByRole('region', { name: 'Plant 00' })).toHaveCount(0, { timeout: 15_000 })
    await expect(page.getByRole('button', { name: /^Plant 00,/ })).toHaveCount(0)
  })
})

test.describe('A room', () => {
  async function standInHouse(page: Page): Promise<string> {
    const { email } = await registerUser(page, 'Robin')
    await completeOnboarding(page, { spaces: ['Living Room'] })
    furnish(email)
    test.skip(!(await hasWebGL2(page)), "This browser gives no WebGL2, so the house can't be drawn here")
    await page.goto('/')
    await expect(page.locator('canvas[data-drawn="house"]')).toBeVisible({ timeout: 15_000 })
    return email
  }

  const roomName = (page: Page, room: string) => page.getByRole('button', { name: new RegExp(`^Open ${room}, `) })
  const backChip = (page: Page) => page.getByRole('button', { name: 'Back to the house' })

  async function openRoom(page: Page, room: string): Promise<Locator> {
    await roomName(page, room).focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('heading', { level: 1, name: room })).toBeVisible({ timeout: 15_000 })
    return page.getByRole('region', { name: room, exact: true })
  }

  test('opens and is left by keyboard, by browser Back and after a reload, with focus back on its name', async ({
    page,
  }) => {
    await standInHouse(page)
    await openRoom(page, 'Study')
    await expect(page).toHaveURL(/\/spaces\/\d+$/)
    await expect(backChip(page)).toBeFocused()
    await expect(page.getByRole('img', { name: 'Study, 2 plants' })).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(page).toHaveURL('/')
    await expect(roomName(page, 'Study')).toBeFocused({ timeout: 15_000 })

    await openRoom(page, 'Study')
    await page.goBack()
    await expect(page).toHaveURL('/')
    await expect(roomName(page, 'Study')).toBeFocused({ timeout: 15_000 })

    await openRoom(page, 'Study')
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'Study' })).toBeVisible({ timeout: 15_000 })
    await backChip(page).press('Enter')
    await expect(page).toHaveURL('/')
    await expect(page.getByRole('heading', { level: 1, name: /need/ })).toBeVisible({ timeout: 15_000 })
  })

  const rail = (page: Page) => page.getByRole('navigation', { name: 'Rooms' })
  const expectRoom = (page: Page, room: string) =>
    expect(page.getByRole('heading', { level: 1, name: room })).toBeVisible({ timeout: 15_000 })

  // One push, and then the quiet that ends it: what comes within 140ms is the same push.
  // Forced, as a label may stand over the middle of the drawing.
  async function wheel(page: Page, over: Locator, deltaY: number): Promise<void> {
    await over.hover({ force: true })
    await page.mouse.wheel(0, deltaY)
    await page.waitForTimeout(300)
  }

  test('gives way to the next by the wheel, the arrows, the stepper and the rail, and one Back ends the walk', async ({
    page,
  }) => {
    await standInHouse(page)
    const drawing = page.locator('canvas')
    await wheel(page, drawing, -100)
    await expect(page).toHaveURL('/')
    await wheel(page, drawing, 100)
    await expectRoom(page, 'Living Room')
    await wheel(page, drawing, 100)
    await expectRoom(page, 'Study')
    await expect(page.getByText('Room 2 of 3', { exact: true })).toBeVisible()

    await page.keyboard.press('ArrowDown')
    await expectRoom(page, 'Garden')
    await page.keyboard.press('ArrowDown')
    await expect(page.getByText('Room 3 of 3', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Previous room' }).press('Enter')
    await expectRoom(page, 'Study')
    await expect(page.getByRole('button', { name: 'Previous room' })).toBeFocused()
    await rail(page)
      .getByRole('button', { name: /^Living Room/ })
      .click()
    await expectRoom(page, 'Living Room')
    await expect(rail(page).locator('[aria-current]')).toHaveText('Living Room')

    await page.goBack()
    await expect(page).toHaveURL('/')
    await expect(roomName(page, 'Living Room')).toBeFocused({ timeout: 15_000 })
  })

  // A second canvas would mean the scene was thrown away and built again.
  test("keeps one drawing through every address of Home, and is under a plant's page when it was opened from it", async ({
    page,
  }) => {
    await standInHouse(page)
    await page.locator('canvas').evaluate((canvas) => {
      canvas.dataset.first = 'true'
    })
    const firstDrawing = page.locator('canvas[data-first]')
    const room = await openRoom(page, 'Living Room')
    await expect(firstDrawing).toBeVisible()
    await page.keyboard.press('ArrowDown')
    await expectRoom(page, 'Study')
    await page.keyboard.press('Escape')
    await expect(roomName(page, 'Study')).toBeFocused({ timeout: 15_000 })
    await page.getByRole('button', { name: /^Plant 00,/ }).press('Enter')
    await expect(page).toHaveURL(/\/plants\/\d+\/summary$/)
    await page.goBack()
    await expect(page).toHaveURL('/')
    await expect(firstDrawing).toBeVisible()

    await openRoom(page, 'Living Room')
    await room.getByRole('link', { name: /^Plant 00,/ }).press('Enter')
    await expect(page).toHaveURL(/\/spaces\/\d+\/plants\/\d+$/)
    await page.getByRole('link', { name: 'Living Room', exact: true }).click()
    await expectRoom(page, 'Living Room')
  })

  test('is left after a walk by Escape and by the back chip, ending on the name of the last room seen', async ({
    page,
  }) => {
    await standInHouse(page)
    for (const leave of [() => page.keyboard.press('Escape'), () => backChip(page).click()]) {
      await openRoom(page, 'Living Room')
      await page.keyboard.press('ArrowDown')
      await expectRoom(page, 'Study')
      await leave()
      await expect(page).toHaveURL('/')
      await expect(roomName(page, 'Study')).toBeFocused({ timeout: 15_000 })
    }
  })

  test('lets the wheel scroll its tiles, and steps only from a push begun at their end', async ({ page }) => {
    const email = await standInHouse(page)
    runRails(`
study = User.find_by!(email: '${email}').spaces.find_by!(name: 'Study')
20.times { |index| study.plants.create!(nickname: "Extra #{index}") }
`)
    await page.reload()
    const room = await openRoom(page, 'Study')
    const tiles = room.getByRole('listitem')
    await wheel(page, tiles.first(), 200)
    await expect(tiles.first()).not.toBeInViewport({ ratio: 1 })
    await wheel(page, tiles.nth(6), 5000)
    await expect(tiles.last()).toBeInViewport()
    await expectRoom(page, 'Study')

    await wheel(page, tiles.last(), 100)
    await expectRoom(page, 'Garden')
  })

  test('opens a room added from its rail, and gives focus to Add space when the last archived one goes back', async ({
    page,
  }) => {
    const email = await standInHouse(page)
    runRails(`User.find_by!(email: '${email}').spaces.create!(name: 'Attic', archived_at: Time.current)`)
    await page.reload()
    await openRoom(page, 'Study')
    await rail(page).getByRole('button', { name: 'Add space' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Name').fill('Sunroom')
    await dialog.getByRole('button', { name: /Continue/ }).click()
    await dialog.getByRole('button', { name: 'Add space' }).click()
    await expect(dialog.getByText('Sunroom added')).toBeVisible()
    await dialog.getByRole('button', { name: 'Done' }).click()
    await expectRoom(page, 'Sunroom')

    await rail(page).getByRole('button', { name: '1 archived space' }).press('Enter')
    await page.getByRole('button', { name: 'Restore Attic' }).press('Enter')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(rail(page).getByRole('button', { name: 'Add space' })).toBeFocused()
    await expect(rail(page).getByRole('button', { name: /^Attic/ })).toBeVisible()
    await expectRoom(page, 'Sunroom')
  })

  test('has the care of its plants logged from their tiles', async ({ page }) => {
    await standInHouse(page)
    const room = await openRoom(page, 'Study')
    await expect(room.getByText('Plant 10 and Plant 11 are waiting on you.')).toBeVisible()
    const marks = page.locator('.house-plant-label').filter({ has: page.locator('.plant-tag') })
    const ringOf = (plant: string) => marks.filter({ hasText: plant }).locator('.care-ring')
    await expect(ringOf('Plant 10')).toBeVisible({ timeout: 15_000 })

    await room.getByRole('button', { name: 'Water Plant 10' }).click()
    await expect(room.getByText('Plant 11 is waiting on you.')).toBeVisible()
    await expect(ringOf('Plant 10')).toHaveCount(0)
    await expect(ringOf('Plant 11')).toBeVisible()
  })

  test('is walked by Tab through its tiles alone, each plant reached once', async ({ page }) => {
    await standInHouse(page)
    const room = await openRoom(page, 'Study')
    await expect(backChip(page)).toBeFocused()

    const reached: string[] = []
    for (let step = 0; step < 15; step++) {
      await page.keyboard.press('Tab')
      const name = await page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? '')
      if (/^Plant 1\d, /.test(name)) {
        reached.push(name.split(',')[0])
        await expect(room.locator('[data-lit="true"]')).toHaveCount(1)
      }
    }
    expect(reached).toEqual(['Plant 10', 'Plant 11'])
  })

  test('stays open when archiving it is refused, and closes to the house once it is done', async ({ page }) => {
    const email = await standInHouse(page)
    runRails(`User.find_by!(email: '${email}').spaces.create!(name: 'Hall', icon: 'hallway')`)
    await page.reload()
    const room = await openRoom(page, 'Hall')
    await expect(room.getByText('No plants in here yet')).toBeVisible()

    const archive = async () => {
      await room.getByRole('button', { name: 'Hall actions' }).click()
      await page.getByRole('menuitem', { name: 'Archive space' }).click()
    }
    await page.route('**/archive', (route) => route.fulfill({ status: 500, json: {} }))
    await archive()
    await expect(page.getByText("Couldn't archive Hall")).toBeVisible()
    await expect(page.getByRole('heading', { level: 1, name: 'Hall' })).toBeVisible()

    await page.unroute('**/archive')
    await archive()
    await expect(page.getByText('Hall archived')).toBeVisible()
    await expect(page).toHaveURL('/')
    await expect(page.getByRole('heading', { level: 1, name: /need/ })).toBeFocused({ timeout: 15_000 })
    await expect(roomName(page, 'Hall')).toHaveCount(0)
  })

  test('is where the skip link goes in the list, and where the way back returns to', async ({ page }) => {
    await standInHouse(page)
    await openRoom(page, 'Study')
    await page.getByRole('link', { name: 'Skip the drawing: list rooms and plants' }).press('Enter')
    await expect(page).toHaveURL(/\/spaces\/\d+\?view=simple$/)
    await expect(page.getByRole('heading', { level: 2, name: 'Study' })).toBeFocused()

    await standInNotice(page).getByRole('button', { name: 'Back to the house' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Study' })).toBeVisible({ timeout: 15_000 })
    await expect(page).toHaveURL(/\/spaces\/\d+$/)
  })
})

test.describe('Home when the house cannot stand', () => {
  test('without 3D, lists the rooms, says why, and keeps House saved', async ({ page }) => {
    await withholdWebGL2(page)
    const { email } = await registerUser(page, 'Robin')
    await completeOnboarding(page, { spaces: ['Living Room'] })
    saveHomeView(email, 'house')
    await page.goto('/')

    await expect(page.getByRole('region', { name: 'Living Room' })).toBeVisible()
    await expect(standInNotice(page)).toContainText("The house can't be drawn here.")
    await page.getByRole('button', { name: 'Try the house again' }).click()
    await expect(page.getByText("The house still can't be drawn here.")).toBeVisible()
    expect(savedHomeView(email)).toBe('house')
  })

  test('when its code would not load, a try from the menu on another page opens it', async ({ page }) => {
    const { email } = await registerUser(page, 'Robin')
    await completeOnboarding(page, { spaces: ['Living Room'] })
    furnish(email)
    test.skip(!(await hasWebGL2(page)), "This browser gives no WebGL2, so the house can't be drawn here")

    await page.route('**/src/scene/**', (route) => route.abort())
    await page.goto('/')
    await expect(standInNotice(page)).toContainText('The house would not load.')
    expect(savedHomeView(email)).toBe('house')

    // A try still on its way keeps the button's name, focus and place.
    let letItFail = () => {}
    const held = new Promise<void>((resolve) => (letItFail = resolve))
    await page.unroute('**/src/scene/**')
    await page.route('**/src/scene/**', (route) => held.then(() => route.abort()))
    const tryAgain = standInNotice(page).getByRole('button', { name: 'Try the house again' })
    await tryAgain.click()
    await expect(tryAgain).toHaveAttribute('aria-busy', 'true')
    await expect(tryAgain).toBeFocused()
    letItFail()
    await expect(page.getByText('The house still would not load.')).toBeVisible()
    await expect(tryAgain).toBeFocused()

    await page.unroute('**/src/scene/**')
    await page.getByRole('link', { name: 'Journal' }).click()
    await expectArrival(page, /\/journal$/)
    await openFromMenu(page, 'Try the house again')
    await expect(page.locator('canvas[data-drawn="house"]')).toBeVisible({ timeout: 15_000 })
    await expect(page).toHaveURL('/')
    await expect(standInNotice(page)).toHaveCount(0)
  })

  test('when its drawing is lost, focus goes to the reason, and a try brings it back', async ({ page }) => {
    const { email } = await registerUser(page, 'Robin')
    await completeOnboarding(page, { spaces: ['Living Room'] })
    furnish(email)
    test.skip(!(await hasWebGL2(page)), "This browser gives no WebGL2, so the house can't be drawn here")
    await page.goto('/')
    const canvas = page.locator('canvas[data-drawn="house"]')
    await expect(canvas).toBeVisible({ timeout: 15_000 })
    await page.getByRole('button', { name: 'Turn left' }).focus()

    await canvas.evaluate((element: HTMLCanvasElement) => {
      element.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext()
    })
    const notice = standInNotice(page)
    await expect(notice).toContainText('The house stopped drawing.')
    await expect(notice).toBeFocused()

    await notice.getByRole('button', { name: 'Try the house again' }).click()
    await expect(canvas).toBeVisible({ timeout: 15_000 })
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
    expect(savedHomeView(email)).toBe('house')
  })

  test('asks for none of the 3D code for someone who saved the Simple view', async ({ page }) => {
    const asked: string[] = []
    page.on('request', (request) => {
      if (/\/src\/scene\/|three/.test(new URL(request.url()).pathname)) asked.push(request.url())
    })
    await registerUser(page, 'Robin')
    await completeOnboarding(page, { spaces: ['Living Room'] })

    await expect(page.getByRole('region', { name: 'Living Room' })).toBeVisible()
    await expect(page.getByText('Your home view is still set to House.')).toHaveCount(0)
    for (const path of ['/', '/journal', '/encyclopedia', '/me']) {
      await page.goto(path)
      await page.waitForLoadState('networkidle')
    }
    expect(asked).toEqual([])
  })
})

// The browser draws pictures of the page while the views change places, so
// what a person sees is on those and not on the elements themselves.
test('the cards and the title stay in sight while the house and the list change places', async ({ page }) => {
  const { email } = await registerUser(page, 'Robin')
  await completeOnboarding(page, { spaces: ['Living Room'] })
  furnish(email)
  test.skip(!(await hasWebGL2(page)), "This browser gives no WebGL2, so the house can't be drawn here")
  await page.goto('/')
  await expect(page.locator('canvas[data-drawn="house"]')).toBeVisible({ timeout: 15_000 })

  const watchSwap = () =>
    page.evaluate(
      () =>
        new Promise<{ cards: number[]; title: number[]; leaving: number[] }>((resolve) => {
          const seen = { cards: [] as number[], title: [] as number[], leaving: [] as number[] }
          const picture = (name: string) => getComputedStyle(document.documentElement, `::view-transition-${name}`)
          const opacityOf = (name: string) => {
            const { display, opacity } = picture(name)
            return display === 'none' ? 0 : Number(opacity)
          }
          const wasHouse = Boolean(document.querySelector('.home-house'))
          const look = () => {
            const isRunning = document.documentElement.matches(':active-view-transition')
            const hasChanged = wasHouse !== Boolean(document.querySelector('.home-house'))
            if (isRunning && hasChanged) {
              seen.cards.push(opacityOf('new(home-cards)'))
              seen.title.push(opacityOf('new(home-title)'))
              seen.leaving.push(opacityOf(wasHouse ? 'old(home-house)' : 'old(home-list)'))
            }
            if (!isRunning && seen.cards.length > 0) resolve(seen)
            else requestAnimationFrame(look)
          }
          look()
        }),
    )

  const controls = {
    'the skip link': page.getByRole('link', { name: 'Skip the drawing: list rooms and plants' }),
    'the way back': page.getByRole('button', { name: 'Back to the house' }),
  }
  for (const [link, control] of Object.entries(controls)) {
    const swap = watchSwap()
    await control.press('Enter')
    const { cards, title, leaving } = await swap

    expect(Math.min(...cards), `the cards, after "${link}"`).toBe(1)
    expect(Math.min(...title), `the title, after "${link}"`).toBe(1)
    expect(leaving.at(-1), `what is leaving, after "${link}"`).toBe(0)
  }
})
