import { expect, type Page } from '@playwright/test'
import { completeOnboarding, registerUser } from '../helpers/onboarding'
import { test } from '../helpers/test'

async function addPlant(page: Page): Promise<string> {
  await page.getByRole('button', { name: /Add a plant/ }).click()
  await expect(page.getByRole('dialog', { name: /Add a plant/ })).toBeVisible()
  await page
    .getByRole('button', { name: /Snake Plant/i })
    .first()
    .click()
  await page.getByLabel('Nickname').fill('Hisser')
  await page
    .getByRole('button', { name: /^Add plant$/i })
    .last()
    .click()
  await expect(page).toHaveURL(/\/plants\/\d+$/)
  return new URL(page.url()).pathname
}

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
// (`overflow-x-auto`, Today's plants row) pass.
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
      const plantPath = await addPlant(page)
      const speciesPath = await firstSpeciesPath(page)

      for (const path of [
        '/',
        '/house?view=rooms',
        '/house?view=list',
        plantPath,
        '/journal',
        '/encyclopedia',
        speciesPath,
        '/me',
      ]) {
        await expectNoHorizontalOverflow(page, path)
      }
    })
  })
}
