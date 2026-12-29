#!/usr/bin/env node
// Enforces where files live. CLAUDE.md "Tests": tests live in tests/, never beside
// their source, and each Vitest file mirrors a file under src/ one-for-one.
// CLAUDE.md "Client directory layout": components/ holds components, not helpers.
// Source files with no test are a warning, not a failure: 100+ predate the rule.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const clientRoot = join(dirname(fileURLToPath(import.meta.url)), '../..')
const SOURCE_EXTENSIONS = ['ts', 'tsx', 'js', 'jsx']
const TEST_FILE = /\.(test|spec)\.[jt]sx?$/

// Playwright flows test journeys, not a single source file.
const FLOW_SPEC = /^(e2e\/.*|pages\/[^/]+)\.spec\.[jt]s$/

// Tests with no single source twin, each with the reason it stands alone.
const ALLOWED_UNMIRRORED = {
  'api.client.spec.ts': 'Playwright smoke check that the app boots at all',
  'scripts/check/comments.test.ts': 'tests a lint script in client/scripts, which has no src twin',
  'scripts/check/prop-drilling.test.ts': 'tests a lint script in client/scripts, which has no src twin',
}

// Source files that need no test twin of their own, each with the reason.
const ALLOWED_UNTESTED = {
  'src/main.tsx': 'entry point; every Playwright spec boots it',
  'src/App.tsx': 'route table; Playwright specs drive every route',
  'src/pages/NotFound.tsx': 'Playwright app.spec + error-states.spec',
  'src/pages/auth/Login.tsx': 'Playwright app.spec',
  'src/pages/auth/Register.tsx': 'Playwright registerUser helper, used by every flow spec',
}

// Plain .ts files allowed under components/, each with the reason.
const ALLOWED_COMPONENT_CONFIG = {
  'src/components/encyclopedia/filter/config.ts': 'the filter options this one toolbar offers',
  'src/components/journal/filter/config.ts': 'the filter options this one toolbar offers',
  'src/components/onboarding/intentConfig.ts': 'which steps the wizard skips for each intent',
}
const DECLARATION_FILE = /\.d\.ts$/
const RUNTIME_EXPORT = /^export (?!type\b|interface\b)/m
const ERRORS_ONLY = process.argv.includes('--errors-only')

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

for (const path of walk(join(clientRoot, 'src/components'))) {
  const sourcePath = relative(clientRoot, path)
  if (sourcePath.endsWith('.ts') && !(sourcePath in ALLOWED_COMPONENT_CONFIG)) {
    failures.push(`${sourcePath}: components/ holds components — a helper goes in utils/ or hooks/, a type in types/`)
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

const untested = walk(join(clientRoot, 'src')).filter((path) => {
  const sourcePath = relative(clientRoot, path)
  if (!/\.tsx?$/.test(sourcePath) || DECLARATION_FILE.test(sourcePath) || sourcePath in ALLOWED_UNTESTED) return false
  if (!RUNTIME_EXPORT.test(readFileSync(path, 'utf8'))) return false

  const stem = relative(join(clientRoot, 'src'), path).replace(/\.tsx?$/, '')
  return !['test.ts', 'test.tsx', 'spec.ts'].some((suffix) =>
    existsSync(join(clientRoot, 'tests', `${stem}.${suffix}`)),
  )
})

if (untested.length > 0 && !ERRORS_ONLY) {
  console.warn(`Test layout warning: ${untested.length} source files have no test under tests/:`)
  for (const path of untested) console.warn(`  ${relative(clientRoot, path)}`)
}

if (failures.length > 0) {
  console.error('Test and file layout (CLAUDE.md "Tests", "Client directory layout"):')
  for (const failure of failures) console.error(`  ${failure}`)
  process.exit(1)
}

console.log('Test layout OK')
