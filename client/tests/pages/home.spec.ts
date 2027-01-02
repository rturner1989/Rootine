import { expect, type Page } from '@playwright/test'
import weather from '../fixtures/api/weather.json' with { type: 'json' }
import { completeOnboarding, registerUser } from '../helpers/onboarding'
import { runRails } from '../helpers/rails'
import { test } from '../helpers/test'

async function registerAtHome(page: Page, spaces = ['Living Room']): Promise<string> {
  const { email } = await registerUser(page, 'Robin')
  await completeOnboarding(page, { spaces })
  return email
}

function seedThirstyPlant(email: string, nickname = 'Spike'): void {
  runRails(`
space = User.find_by!(email: '${email}').spaces.find_by!(name: 'Living Room')
plant = space.plants.create!(nickname: '${nickname}', species: Species.where.not(watering_frequency_days: nil).first!)
plant.reload.update_columns(last_watered_at: (plant.calculated_watering_days + 2).days.ago, last_fed_at: Time.current)
`)
}

async function chooseForRoom(page: Page, room: string, item: string): Promise<void> {
  await page.getByRole('button', { name: `${room} actions` }).click()
  await page.getByRole('menuitem', { name: item }).click()
}

test.describe('Home', () => {
  test('watering a due plant from its tile clears the count, the edge and the button', async ({ page }) => {
    const email = await registerAtHome(page)
    seedThirstyPlant(email)
    const dashboardRequests: string[] = []
    page.on('request', (request) => {
      if (request.url().includes('/api/v1/dashboard')) dashboardRequests.push(request.url())
    })
    await page.reload()

    await expect(page.getByRole('heading', { level: 1, name: 'Spike needs you today.' })).toBeVisible()
    await expect(page.getByText('Spike is waiting on you.')).toBeVisible()
    const tile = page.getByRole('region', { name: 'Living Room' }).getByRole('listitem')
    await expect(tile).toContainText('Water · 2 days overdue')
    await expect(tile).toHaveClass(/plant-tile-due/)
    const picture = tile.locator('img')
    await expect(picture).toHaveAttribute('src', /-struggling-\w+\.webp\?v=/)
    await expect.poll(() => picture.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0)

    await tile.getByRole('button', { name: 'Water Spike' }).focus()
    await page.keyboard.press('Enter')

    await expect(page.getByText('Watered Spike')).toBeVisible()
    await expect(page.getByRole('heading', { level: 1, name: 'Nothing needs you today.' })).toBeVisible()
    await expect(page.getByText('All quiet in here.')).toBeVisible()
    await expect(tile.getByRole('button', { name: 'Water Spike' })).toHaveCount(0)
    await expect(tile.getByRole('button', { name: 'Spike actions' })).toBeVisible()
    await expect(tile).not.toHaveClass(/plant-tile-due/)
    await expect(tile.getByRole('link')).toBeFocused()
    await expect(picture).toHaveCount(1)
    await expect(picture).not.toHaveAttribute('src', /-struggling-/)

    for (const path of ['/journal', '/encyclopedia', '/me']) {
      await page.goto(path)
      await page.waitForLoadState('networkidle')
    }
    expect(dashboardRequests).toEqual([])
  })

  test('a plant due this week opens from its chip, and is marked done when watered', async ({ page }) => {
    const email = await registerAtHome(page)
    seedThirstyPlant(email)
    await page.reload()

    const week = page.getByRole('complementary', { name: 'This week and milestones' })
    const chip = week.getByRole('link', { name: 'Spike: water, 2 days overdue' })
    await chip.focus()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/plants\/\d+$/)
    await page.goBack()

    await page.getByRole('button', { name: 'Water Spike' }).click()
    await expect(week.getByText('done')).toBeVisible()
    await expect(chip).toHaveCount(0)
    await expect(week.getByText('done')).toHaveCount(0)
    await expect(week.getByText('Overdue')).toHaveCount(0)
  })

  test('the weather is on Home only, and asks for a location when none is saved', async ({ page }) => {
    await page.route('**/api/v1/weather', (route) =>
      route.fulfill({ json: { ...weather, location_label: 'London', location_is_default: false } }),
    )
    await registerAtHome(page)
    const pill = page.getByRole('banner').getByText('Weather: 18°, Overcast, London')
    await expect(pill).toBeAttached()
    await page.getByRole('link', { name: 'Journal' }).click()
    await expect(pill).toHaveCount(0)

    await page.route('**/api/v1/weather', (route) => route.fulfill({ json: { ...weather, location_is_default: true } }))
    await page.goto('/')
    await page.getByRole('link', { name: 'Add your location' }).click()
    await expect(page).toHaveURL(/\/me$/)
  })

  test('adds a space, archives it and restores it', async ({ page }) => {
    await registerAtHome(page)

    await page.getByRole('button', { name: 'Add a space' }).first().click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Name').fill('Sunroom')
    await dialog.getByRole('button', { name: /Continue/ }).click()
    await dialog.getByRole('button', { name: 'Add space' }).click()
    await expect(dialog.getByText(/Sunroom added/)).toBeVisible()
    await dialog.getByRole('button', { name: 'Done' }).click()
    const sunroom = page.getByRole('heading', { level: 2, name: 'Sunroom' })
    await expect(sunroom).toBeVisible()

    await chooseForRoom(page, 'Sunroom', 'Archive space')
    await expect(page.getByText('Sunroom archived')).toBeVisible()
    await expect(sunroom).toHaveCount(0)
    await expect(page.getByRole('heading', { level: 1 }).filter({ visible: true })).toBeFocused()

    await page.getByRole('button', { name: 'Archived spaces · 1' }).click()
    await page.getByRole('dialog', { name: 'Archived spaces' }).getByRole('button', { name: 'Restore Sunroom' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(sunroom).toBeFocused()
    await expect(page.getByRole('button', { name: /Archived spaces/ })).toHaveCount(0)
  })

  test('deleting the only space leaves an invitation to add the first', async ({ page }) => {
    await registerAtHome(page)

    await chooseForRoom(page, 'Living Room', 'Delete space')
    await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click()

    await expect(page.getByRole('heading', { level: 1, name: "Nobody's moved in yet" })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Add your first space' })).toBeVisible()
  })

  test("old addresses open Home at the room they named, and Back does not return to them, and the wizard's rooms are listed", async ({
    page,
  }) => {
    const email = await registerAtHome(page, ['Living Room', 'Kitchen'])
    const kitchenId = runRails(`puts User.find_by!(email: '${email}').spaces.find_by!(name: 'Kitchen').id`)
      .trim()
      .split('\n')
      .at(-1)

    for (const oldAddress of [`/house?view=list&space_id=${kitchenId}`, `/?space_id=${kitchenId}`]) {
      await page.goto('/me')
      await page.goto(oldAddress)
      await expect(page).toHaveURL(`/spaces/${kitchenId}`)
      await expect(page.getByRole('heading', { level: 2, name: 'Kitchen' })).toBeFocused()
      await page.goBack()
      await expect(page).toHaveURL('/me')
      await page.goForward()
    }
    await expect(page.getByRole('heading', { level: 2, name: 'Living Room' })).toBeVisible()
  })

  test('Add a space stays beside a headline whose plant has a very long name', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 800 })
    seedThirstyPlant(await registerAtHome(page), 'Philodendron Birkin by the garden door')
    await page.reload()
    const headline = page.getByRole('heading', { level: 1, name: /needs you today/ })
    await expect(headline).toBeVisible()
    const button = page.getByRole('button', { name: 'Add a space' }).first()
    const [headlineBox, buttonBox] = await Promise.all([headline.boundingBox(), button.boundingBox()])
    if (!headlineBox || !buttonBox) throw new Error('The headline or its button is not on screen')

    expect(buttonBox.x).toBeGreaterThanOrEqual(headlineBox.x + headlineBox.width)
    expect(buttonBox.x + buttonBox.width).toBeCloseTo(1024 - 24, 0)
  })

  test('a moved plant takes the keyboard with it, and leaves the page still for a mouse', async ({ page }) => {
    const rooms = ['Living Room', 'Study', 'Attic', 'Cellar']
    const email = await registerAtHome(page, ['Living Room'])
    runRails(`
user = User.find_by!(email: '${email}')
%w[Study Attic Cellar].each { |name| user.spaces.create!(name: name) }
user.spaces.each { |space| space.plants.create!(nickname: "In #{space.name}", species: Species.first!) }
`)
    await page.setViewportSize({ width: 1200, height: 600 })
    await page.reload()
    const headings = page.getByRole('main').locator('section').getByRole('heading', { level: 2 })
    await expect(headings).toHaveCount(rooms.length)
    const names = await headings.allTextContents()
    const [first, last] = [names[0] as string, names[rooms.length - 1] as string]
    const menuIn = (room: string, plant: string) =>
      page.getByRole('region', { name: room }).getByRole('button', { name: `${plant} actions` })
    const chooseEdit = async (room: string, plant: string) => {
      await menuIn(room, plant).scrollIntoViewIfNeeded()
      await menuIn(room, plant).click()
      await page.getByRole('menuitem', { name: 'Edit plant' }).click()
      await page.getByLabel('Space').selectOption({ label: first })
    }

    await chooseEdit(last, `In ${last}`)
    await page.getByRole('button', { name: 'Save changes' }).focus()
    await page.keyboard.press('Enter')
    await expect(menuIn(first, `In ${last}`)).toBeFocused()
    await expect(menuIn(first, `In ${last}`)).toBeInViewport({ ratio: 0.9 })

    const next = names[rooms.length - 2] as string
    await chooseEdit(next, `In ${next}`)
    await page.getByRole('button', { name: 'Save changes' }).click()
    await expect(menuIn(first, `In ${next}`)).toBeFocused()
    await expect(menuIn(first, `In ${next}`)).not.toBeInViewport()
  })

  test('unauthenticated visits redirect to login', async ({ page }) => {
    for (const path of ['/', '/house']) {
      await page.goto(path)
      await expect(page).toHaveURL(/\/login$/)
    }
  })

  test('a dialog taller than the window scrolls its body and keeps its buttons in reach', async ({ page }) => {
    await registerAtHome(page)
    await page.setViewportSize({ width: 1280, height: 420 })

    await chooseForRoom(page, 'Living Room', 'Edit space')
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('button', { name: 'Save' })).toBeInViewport({ ratio: 1 })
    await expect(dialog.getByRole('button', { name: /^Close/ })).toBeInViewport({ ratio: 1 })
    const box = await dialog.boundingBox()
    expect(box?.y).toBeGreaterThanOrEqual(0)
  })

  test('focus returns to the menu button after search opened over its menu', async ({ page }) => {
    await registerAtHome(page)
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
    await registerAtHome(page)
    await page.setViewportSize({ width: 1280, height: 260 })
    await page.goto('/me')

    await page.getByRole('button', { name: /change password/i }).click()
    const save = page.getByRole('dialog').getByRole('button', { name: /^(Save|Update|Change)/ })
    await expect(save).not.toBeInViewport()
    await save.focus()
    await expect(save).toBeInViewport({ ratio: 1 })
  })
})
