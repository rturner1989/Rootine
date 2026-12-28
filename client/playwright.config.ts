import { defineConfig, type ReporterDescription } from '@playwright/test'

const retries = process.env.CI ? 2 : 0
const workers = process.env.CI ? 3 : undefined
// The JSON report is what CI reads to name the tests that passed only on a retry.
const reporter: ReporterDescription[] = process.env.CI
  ? [['github'], ['list'], ['json', { outputFile: 'test-results/results.json' }]]
  : [['list']]

export default defineConfig({
  testDir: './tests',
  // Only match .spec files — Vitest owns .test.* for component tests.
  testMatch: '**/*.spec.ts',
  globalTeardown: './tests/helpers/globalTeardown.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries,
  workers,
  reporter,
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { browserName: 'chromium' },
    },
  ],
  // Always use the Vite dev server so /api proxy is in play. Locally we
  // attach to the already-running dev stack; in CI we boot a fresh one.
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:5173',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
})
