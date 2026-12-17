#!/usr/bin/env node
// Enforces the CLAUDE.md "Tests" layout: tests live in tests/, never beside
// their source, and each Vitest file mirrors a file under src/ one-for-one.
import { existsSync, readdirSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const clientRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const SOURCE_EXTENSIONS = ['ts', 'tsx', 'js', 'jsx']
const TEST_FILE = /\.(test|spec)\.[jt]sx?$/

// Playwright flows test journeys, not a single source file.
const FLOW_SPEC = /^(e2e\/.*|pages\/[^/]+)\.spec\.[jt]s$/

// Tests with no single source twin, each with the reason it stands alone.
const ALLOWED_UNMIRRORED = {
  'api.client.spec.ts': 'Playwright smoke check that the app boots at all',
}

function walk(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name)
    return entry.isDirectory() ? walk(path) : [path]
  })
}

const failures = []

for (const path of walk(join(clientRoot, 'src'))) {
  if (TEST_FILE.test(path)) {
    failures.push(`${relative(clientRoot, path)}: tests live in tests/, mirroring src/ — move it`)
  }
}

for (const path of walk(join(clientRoot, 'tests'))) {
  const testPath = relative(join(clientRoot, 'tests'), path)
  if (!TEST_FILE.test(testPath) || FLOW_SPEC.test(testPath) || testPath in ALLOWED_UNMIRRORED) continue

  const sourceStem = testPath.replace(TEST_FILE, '')
  const mirrored = SOURCE_EXTENSIONS.some((extension) =>
    existsSync(join(clientRoot, 'src', `${sourceStem}.${extension}`)),
  )
  if (!mirrored) {
    failures.push(`tests/${testPath}: no src/${sourceStem}.{${SOURCE_EXTENSIONS.join(',')}} to mirror`)
  }
}

if (failures.length > 0) {
  console.error('Test layout (CLAUDE.md "Tests"):')
  for (const failure of failures) console.error(`  ${failure}`)
  process.exit(1)
}

console.log('Test layout OK')
