import { expect, type Page } from '@playwright/test'
import weather from '../fixtures/api/weather.json' with { type: 'json' }
import { completeOnboarding, registerUser } from '../helpers/onboarding'
import { addPlantAndOpen } from '../helpers/plants'
import { runRails } from '../helpers/rails'
import { test } from '../helpers/test'

async function firstSpeciesPath(page: Page): Promise<string> {
  await page.goto('/encyclopedia')
  const speciesLink = page.locator('main a[href*="/encyclopedia/species/"]').first()
  await expect(speciesLink).toBeVisible()
  const href = await speciesLink.getAttribute('href')
  expect(href).toBeTruthy()
  return href as string
}

// Ways a page can be too wide: the document scrolls sideways; <main> does (it
// scrolls on its own, overflow-y: auto); an inner box grows a sideways
// scrollbar; or a page's overflow-x clipping hides the excess, which shows as
// an element whose box runs past <main>'s edges. Deliberate scrollers
// (`overflow-x-auto`) pass.
async function expectNoHorizontalOverflow(page: Page, path: string): Promise<void> {
  await page.goto(path)
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
  await page.waitForLoadState('networkidle')
  const overflow = await page.evaluate(() => {
    const main = document.getElementById('main-content') as HTMLElement
    const mainBox = main.getBoundingClientRect()
    const describe = (element: HTMLElement) => `${element.tagName.toLowerCase()}.${element.className}`.slice(0, 120)
    const elements = [...main.querySelectorAll<HTMLElement>('*')]
    const insideScroller = (element: HTMLElement) => element.parentElement?.closest('.overflow-x-auto') != null
    const clipped = elements
      .filter((element) => {
        const box = element.getBoundingClientRect()
        const pastEdge = box.right > mainBox.right + 1 || box.left < mainBox.left - 1
        return box.width > 1 && pastEdge && !insideScroller(element)
      })
      .map(describe)
    const scrolling = elements
      .filter((element) => !element.classList.contains('overflow-x-auto'))
      .filter((element) => /auto|scroll/.test(getComputedStyle(element).overflowX))
      .filter((element) => element.scrollWidth > element.clientWidth + 1)
      .map(describe)
    const pastWindow = [...document.querySelectorAll<HTMLElement>('header *')]
      .filter((element) => element.getBoundingClientRect().right > document.documentElement.clientWidth + 1)
      .map(describe)
    return {
      topBar: pastWindow,
      document: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      main: main.scrollWidth - main.clientWidth,
      clipped,
      scrolling,
    }
  })
  expect(overflow, `${path} is wider than the window`).toEqual({
    topBar: [],
    document: 0,
    main: 0,
    clipped: [],
    scrolling: [],
  })
}

for (const width of [1024, 1440]) {
  test.describe(`No horizontal overflow at ${width}px`, () => {
    test.use({ viewport: { width, height: 900 } })

    test('every main route fits the window', async ({ page }) => {
      test.setTimeout(90_000)
      await registerUser(page, 'Wide Tester')
      await completeOnboarding(page)
      const plantPath = await addPlantAndOpen(page)
      const speciesPath = await firstSpeciesPath(page)

      for (const path of ['/', plantPath, '/journal', '/encyclopedia', speciesPath, '/me']) {
        await expectNoHorizontalOverflow(page, path)
      }
    })

    test('a name that never breaks stays clear of the button beside it', async ({ page }) => {
      const { email } = await registerUser(page, 'Wide Tester')
      await completeOnboarding(page)
      runRails(`User.find_by!(email: '${email}').update_columns(name: '${'W'.repeat(60)}')`)
      await page.goto('/me')
      const name = page.getByRole('heading', { level: 1 }).locator('em')
      await expect(name).toHaveText('W'.repeat(60))
      const [nameBox, buttonBox] = await Promise.all([
        name.boundingBox(),
        page.getByRole('main').getByRole('button', { name: 'Log out' }).boundingBox(),
      ])
      if (!nameBox || !buttonBox) throw new Error('The name or Log out is not on screen')

      expect(nameBox.x + nameBox.width).toBeLessThanOrEqual(buttonBox.x)
    })

    test('Home fits the window with twelve rooms and names that never break', async ({ page }) => {
      const { email } = await registerUser(page, 'Wide Tester')
      await completeOnboarding(page)
      runRails(`
user = User.find_by!(email: '${email}')
11.times { |index| user.spaces.create!(name: "Room#{index}#{'w' * 50}") }
user.spaces.each { |space| 3.times { |index| space.plants.create!(nickname: "P#{index}#{'m' * 58}", species: Species.first!) } }
Plant.where(space: user.spaces).update_all(last_watered_at: 60.days.ago)
`)
      await page.route('**/api/v1/weather', (route) =>
        route.fulfill({ json: { ...weather, location_label: 'L'.repeat(60), location_is_default: false } }),
      )
      await expectNoHorizontalOverflow(page, '/')
      await expect(page.getByRole('main').locator('section').getByRole('heading', { level: 2 })).toHaveCount(12)
      await expect(page.getByRole('complementary').getByText('+32 more')).toBeVisible()
    })
  })
}
