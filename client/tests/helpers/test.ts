import { test as base, type Page, type Route } from '@playwright/test'
import speciesSearchFixture from '../fixtures/api/species-search.json' with { type: 'json' }
import weatherFixture from '../fixtures/api/weather.json' with { type: 'json' }

// Every spec imports `test` from here, not from @playwright/test, so no spec
// reaches a third party. Rails proxies /weather to Open-Meteo and species
// search or a Perenual id to Perenual, and the browser loads species photos
// from Wikimedia: in CI each was a live dependency that failed the run when
// it was slow or down. A species search with `scope=local` stays within our own
// catalogue, so it reaches the API.

const APP_ORIGINS = new Set(['http://localhost:5173', 'http://127.0.0.1:5173'])

// A 1×1 transparent PNG, so an <img> loads rather than falling to its error state.
const BLANK_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
)

function isoDateFromToday(offsetDays: number): string {
  const date = new Date()
  date.setDate(date.getDate() + offsetDays)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

// The captured forecast's dates are fixed, but the week strip lays out the
// seven days from today, so they're re-dated on every request.
function weatherFromToday() {
  return {
    ...weatherFixture,
    week: weatherFixture.week.map((day, offset) => ({ ...day, date: isoDateFromToday(offset) })),
  }
}

async function fulfillThirdParty(route: Route): Promise<void> {
  if (route.request().resourceType() === 'image') {
    await route.fulfill({ status: 200, contentType: 'image/png', body: BLANK_PNG })
    return
  }
  await route.abort('blockedbyclient')
}

export async function stubThirdPartyApis(page: Page): Promise<void> {
  await page.route(
    (url) => !APP_ORIGINS.has(url.origin),
    (route) => fulfillThirdParty(route),
  )
  await page.route('**/api/v1/weather', (route) => route.fulfill({ json: weatherFromToday() }))
  await page.route(
    (url) => url.pathname === '/api/v1/species' && url.searchParams.has('q') && !url.searchParams.has('scope'),
    (route) => route.fulfill({ json: speciesSearchFixture }),
  )
  await page.route(
    (url) => url.pathname.startsWith('/api/v1/species/') && url.searchParams.has('perenual_id'),
    (route) => route.fulfill({ status: 404, json: { error: 'Not found' } }),
  )
}

export const test = base.extend({
  page: async ({ page }, use) => {
    await stubThirdPartyApis(page)
    await use(page)
  },
})
