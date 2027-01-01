import { expect, type Locator, type Page } from '@playwright/test'
import weather from '../fixtures/api/weather.json' with { type: 'json' }
import { expectReachable, expectSoundLayout, expectSoundLayoutAt, WIDTHS } from '../helpers/layout'
import { completeOnboarding, type HomeView, registerUser, saveHomeView } from '../helpers/onboarding'
import { addPlantAndOpen } from '../helpers/plants'
import { runRails } from '../helpers/rails'
import { test } from '../helpers/test'
import { hasWebGL2, withholdWebGL2 } from '../helpers/webgl'

test.use({ contextOptions: { reducedMotion: 'reduce' } })

const NARROWEST_AND_WIDEST = [1024, 2560]
const SHORT_WINDOW = { width: 1024, height: 600 }
const LONG_NAME = 'W'.repeat(120)

async function firstSpeciesPath(page: Page): Promise<string> {
  await page.goto('/encyclopedia')
  const speciesLink = page.locator('main a[href*="/encyclopedia/species/"]').first()
  await expect(speciesLink).toBeVisible()
  const href = await speciesLink.getAttribute('href')
  expect(href).toBeTruthy()
  return href as string
}

async function openPage(page: Page, path: string): Promise<void> {
  await page.goto(path)
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
  await page.waitForLoadState('networkidle')
}

// Twelve rooms, every plant late, and no name with a place to break.
function fillWithLongNames(email: string): void {
  runRails(`
user = User.find_by!(email: '${email}')
user.update_columns(name: '${LONG_NAME}')
11.times { |index| user.spaces.create!(name: "Room#{index}#{'w' * 50}") }
user.spaces.each { |space| 3.times { |index| space.plants.create!(nickname: "P#{index}#{'m' * 58}", species: Species.first!) } }
Plant.where(space: user.spaces).update_all(last_watered_at: 60.days.ago)
`)
}

async function expectNameBesideLogOut(page: Page): Promise<void> {
  const name = page.getByRole('heading', { level: 1 }).locator('em')
  const logOut = page.getByRole('main').getByRole('button', { name: 'Log out' })
  const [nameBox, buttonBox] = await Promise.all([name.boundingBox(), logOut.boundingBox()])
  if (!nameBox || !buttonBox) throw new Error('The name or Log out is not on screen')

  expect(nameBox.x + nameBox.width).toBeLessThanOrEqual(buttonBox.x)
}

// The layout check leaves out what screen readers do, so the tags over an opened
// room's plants are measured here: clear of its tiles and of each other.
async function expectTagsBesideTiles(page: Page): Promise<void> {
  const tags = page.locator('.house-plant-label[data-placed]:not([data-off-canvas]) > .plant-tag')
  await expect(tags).toHaveCount(4, { timeout: 15_000 })
  await expect(async () => {
    const boxes = await tags.evaluateAll((found) => found.map((tag) => tag.getBoundingClientRect().toJSON()))
    const firstTile = await page.getByRole('region', { name: 'Four' }).getByRole('listitem').first().boundingBox()
    for (const [index, box] of boxes.entries()) {
      expect(box.right).toBeLessThan(firstTile?.x ?? 0)
      for (const other of boxes.slice(index + 1)) {
        const isApart =
          box.right <= other.left || other.right <= box.left || box.bottom <= other.top || other.bottom <= box.top
        expect(isApart).toBe(true)
      }
    }
  }).toPass({ timeout: 15_000 })
}

async function signUp(page: Page): Promise<string> {
  const { email } = await registerUser(page, 'Wide Tester')
  await completeOnboarding(page)
  return email
}

test('every page holds together at every width', async ({ page }) => {
  test.setTimeout(90_000)
  await signUp(page)
  const plantPath = await addPlantAndOpen(page)
  const speciesPath = await firstSpeciesPath(page)

  for (const path of ['/', plantPath, '/journal', '/encyclopedia', speciesPath, '/me']) {
    await openPage(page, path)
    await expectSoundLayoutAt(page, WIDTHS, path)
  }
})

test('names that never break hold together at every width', async ({ page }) => {
  test.setTimeout(90_000)
  const email = await signUp(page)
  const plantPath = await addPlantAndOpen(page, 'M'.repeat(60))
  fillWithLongNames(email)
  await page.route('**/api/v1/weather', (route) =>
    route.fulfill({ json: { ...weather, location_label: 'L'.repeat(60), location_is_default: false } }),
  )

  for (const path of ['/', plantPath, '/journal', '/me']) {
    await openPage(page, path)
    await expectSoundLayoutAt(page, WIDTHS, `${path}, long names`)
  }

  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 })
    await expectNameBesideLogOut(page)
  }

  await openPage(page, '/')
  await expect(page.getByRole('main').locator('section').getByRole('heading', { level: 2 })).toHaveCount(12)
  await expect(page.getByRole('complementary').getByRole('button', { name: /^\+\d+ more for / })).toBeVisible()
})

test('the house view holds together at every width and never scrolls, with its cards in reach', async ({ page }) => {
  test.setTimeout(90_000)
  const email = await signUp(page)
  fillWithLongNames(email)
  test.skip(!(await hasWebGL2(page)), "This browser gives no WebGL2, so the house can't be drawn here")

  saveHomeView(email, 'house')
  await openPage(page, '/')
  await expect(page.locator('canvas[data-drawn="house"]')).toBeVisible({ timeout: 15_000 })
  await expectSoundLayoutAt(page, WIDTHS, 'the house view')

  await page
    .getByRole('button', { name: /^Add a plant to / })
    .first()
    .focus()
  await expectSoundLayoutAt(page, WIDTHS, "the house view with a room's label and actions showing")

  await page.getByRole('complementary').getByRole('button', { name: /^P0/ }).first().click()
  await expect(page.getByRole('button', { name: 'Back to the house' })).toBeFocused()
  await expectSoundLayoutAt(page, WIDTHS, 'the quick look of a plant with a long name')
  await page.setViewportSize(SHORT_WINDOW)
  await expectReachable(page.getByRole('link', { name: /^Open .*'s page/ }))
  // A press at the quick look's scrollbar edge lands on the quick look, not the
  // house behind it, so the scrollbar can be dragged.
  const scroller = page
    .getByRole('region')
    .filter({ has: page.getByRole('link', { name: /^Open .*'s page/ }) })
    .locator('> div')
  const hit = await scroller.evaluate((element) => {
    const box = element.getBoundingClientRect()
    return element.contains(document.elementFromPoint(box.right - 3, box.top + box.height / 2))
  })
  expect(hit).toBe(true)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Back to the house' })).toHaveCount(0)
  await page.getByRole('button', { name: /^\+\d+ more for overdue$/ }).click()
  await expect(page.getByRole('button', { name: 'Show fewer for overdue' })).toBeVisible()
  await expectSoundLayoutAt(page, WIDTHS, 'the house view with a Next few days row open')

  await page.setViewportSize(SHORT_WINDOW)
  const main = page.getByRole('main')
  await expect
    .poll(() => main.evaluate((element) => element.scrollHeight - element.clientHeight))
    .toBeLessThanOrEqual(0)
  await expectReachable(page.getByRole('heading', { name: 'Milestones' }))
})

test('an opened room holds together at every width, full, and with no plants, beside a rail of twelve', async ({
  page,
}) => {
  test.setTimeout(90_000)
  const email = await signUp(page)
  const roomIds = runRails(`
user = User.find_by!(email: '${email}')
user.update!(home_view: 'house')
full = user.spaces.create!(name: "Full#{'w' * 50}")
12.times { |index| full.plants.create!(nickname: "P#{index}#{'m' * 58}", species: Species.first!) }
full.plants.update_all(last_watered_at: 60.days.ago)
empty = user.spaces.create!(name: "Empty#{'w' * 50}")
four = user.spaces.create!(name: 'Four')
4.times { |index| four.plants.create!(nickname: "T#{index}#{'m' * 58}", species: Species.first!) }
8.times { |index| user.spaces.create!(name: "Room#{index}#{'w' * 50}") }
user.spaces.create!(name: 'Attic', archived_at: Time.current)
puts "rooms=#{full.id},#{empty.id},#{four.id}"
`).match(/rooms=(\d+),(\d+),(\d+)/)
  if (!roomIds) throw new Error('The rooms were not made')
  test.skip(!(await hasWebGL2(page)), "This browser gives no WebGL2, so the house can't be drawn here")

  for (const [where, roomId] of Object.entries({ 'a full room': roomIds[1], 'an empty room': roomIds[2] })) {
    await openPage(page, `/?space_id=${roomId}`)
    await expect(page.getByRole('button', { name: 'Back to the house' })).toBeVisible({ timeout: 15_000 })
    await expect(page.getByText(/^Room \d+ of 12$/)).toBeVisible()
    await expectSoundLayoutAt(page, WIDTHS, where)
  }

  await openPage(page, `/?space_id=${roomIds[3]}`)
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 })
    await expectTagsBesideTiles(page)
  }

  await openPage(page, `/?space_id=${roomIds[1]}`)
  await page.setViewportSize(SHORT_WINDOW)
  await expectReachable(page.getByRole('main').getByRole('listitem').last().getByRole('button').last())
  await expectReachable(
    page.getByRole('navigation', { name: 'Rooms' }).getByRole('button', { name: '1 archived space' }),
  )
  await expectReachable(page.getByRole('button', { name: 'Next room' }))
})

test('the reasons the list stands in for the house hold together at every width', async ({ page }) => {
  await withholdWebGL2(page)
  const email = await signUp(page)
  saveHomeView(email, 'house')

  // No 3D has the longest words; a list asked for has the shortest.
  for (const { path, control } of [
    { path: '/', control: page.getByRole('button', { name: 'Try the house again' }) },
    { path: '/?view=simple', control: page.getByRole('button', { name: 'Back to the house' }) },
  ]) {
    await openPage(page, path)
    await expect(page.getByText(/Your home view is still set to House\./)).toBeVisible()
    await expectSoundLayoutAt(page, WIDTHS, `the notice at ${path}`)
    await expectReachable(control)
  }
})

test('Home with no rooms, and Home that failed, hold together at every width in both views', async ({ page }) => {
  test.setTimeout(90_000)
  const email = await signUp(page)
  runRails(`User.find_by!(email: '${email}').spaces.update_all(archived_at: Time.current, name: '${'w'.repeat(60)}')`)
  const views: { saved: HomeView; where: string }[] = [{ saved: 'simple', where: 'the Simple view' }]
  if (await hasWebGL2(page)) views.push({ saved: 'house', where: 'the house' })

  for (const { saved, where } of views) {
    saveHomeView(email, saved)
    await openPage(page, '/')
    await expect(page.getByRole('heading', { level: 1, name: "Nobody's moved in yet" })).toBeVisible()
    await expectSoundLayoutAt(page, WIDTHS, `${where} with no rooms`)

    await page.setViewportSize({ width: WIDTHS[0] ?? 1024, height: 900 })
    const sizeOf = async (name: string) => {
      const button = page.getByRole('button', { name })
      const box = await button.boundingBox()
      const fontSize = await button.evaluate((element) => getComputedStyle(element).fontSize)
      return { top: box?.y, height: box?.height, fontSize }
    }
    expect(await sizeOf('Archived spaces · 1'), `${where}: the two buttons share a row and a size`).toEqual(
      await sizeOf('Add your first space'),
    )
  }

  await page.getByRole('button', { name: 'Archived spaces · 1' }).click()
  const dialog = page.getByRole('dialog', { name: 'Archived spaces' })
  await expect(dialog).toBeVisible()
  await expectSoundLayoutAt(page, NARROWEST_AND_WIDEST, 'the archived spaces', dialog)
  await page.setViewportSize(SHORT_WINDOW)
  await expectReachable(dialog.getByRole('button', { name: 'Done' }))

  await page.route('**/api/v1/spaces', (route) => route.fulfill({ status: 500, json: {} }))
  for (const { saved, where } of views) {
    saveHomeView(email, saved)
    await openPage(page, '/')
    await expect(page.getByRole('heading', { level: 1, name: 'The house would not open' })).toBeVisible()
    await expectSoundLayoutAt(page, WIDTHS, `${where} after failing to load`)
    await page.setViewportSize(SHORT_WINDOW)
    await expectReachable(page.getByRole('button', { name: 'Try again' }))
  }
})

test('onboarding greets a long name without spilling', async ({ page }) => {
  const { email } = await registerUser(page, 'Wide Tester')
  runRails(`User.find_by!(email: '${email}').update_columns(name: '${LONG_NAME}')`)
  await openPage(page, '/welcome/done')
  await expect(page.getByRole('heading', { level: 1 })).toContainText(LONG_NAME)
  await expectSoundLayoutAt(page, NARROWEST_AND_WIDEST, 'onboarding, last step')
})

test('menus and dialogs hold together, and their buttons can be reached in a short window', async ({ page }) => {
  test.setTimeout(90_000)
  await signUp(page)
  await addPlantAndOpen(page, 'Monty')
  await openPage(page, '/')
  const chooseFrom = (name: string, item: string) => async () => {
    await page.getByRole('button', { name: `${name} actions` }).click()
    await page.getByRole('menuitem', { name: item }).click()
  }
  const dialog = page.getByRole('dialog')

  type Layer = { where: string; open: () => Promise<void>; layer: Locator; lastControl?: Locator }
  const layers: Layer[] = [
    {
      where: 'main menu',
      open: () => page.getByRole('button', { name: 'Menu', exact: true }).click(),
      layer: page.getByRole('menu'),
      lastControl: page.getByRole('menuitem', { name: 'Log out' }),
    },
    { where: 'search', open: () => page.keyboard.press('ControlOrMeta+k'), layer: dialog },
    { where: 'notifications', open: () => page.getByRole('button', { name: /notifications/i }).click(), layer: dialog },
    { where: 'add a plant', open: () => page.getByRole('button', { name: /^Add a plant to/ }).click(), layer: dialog },
    {
      where: 'add a space',
      open: () => page.getByRole('button', { name: 'Add a space' }).first().click(),
      layer: dialog,
      lastControl: dialog.getByRole('button', { name: /^Continue/ }),
    },
    {
      where: 'edit a space',
      open: chooseFrom('Living Room', 'Edit'),
      layer: dialog,
      lastControl: dialog.getByRole('button', { name: /^Save/ }),
    },
    {
      where: 'delete a space',
      open: chooseFrom('Living Room', 'Delete'),
      layer: dialog,
      lastControl: dialog.getByRole('button', { name: /^Delete/ }),
    },
    {
      where: 'edit a plant',
      open: chooseFrom('Monty', 'Edit'),
      layer: dialog,
      lastControl: dialog.getByRole('button', { name: /^Save/ }),
    },
    {
      where: 'delete a plant',
      open: chooseFrom('Monty', 'Delete'),
      layer: dialog,
      lastControl: dialog.getByRole('button', { name: /^Delete/ }),
    },
  ]

  for (const { where, open, layer, lastControl } of layers) {
    await open()
    await expect(layer).toBeVisible()
    await expectSoundLayoutAt(page, NARROWEST_AND_WIDEST, where, layer)

    await page.setViewportSize(SHORT_WINDOW)
    await expectSoundLayout(page, where, layer)
    if (lastControl) {
      await expectReachable(lastControl)
    }

    await page.keyboard.press('Escape')
    await expect(layer).toBeHidden()
  }
})
