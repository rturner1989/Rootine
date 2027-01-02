#!/usr/bin/env node
// Renders every plant picture, the shut house lit and unlit, and a room of each
// kind, from the scene's models. Saves them to public/plants/, then writes their
// fingerprint to src/utils/plant/pictureVersion.ts.
// Run it by hand (npm run pictures) whenever a model, a posture, a room or the
// light changes, and commit the pictures with the change.
//
// It serves this checkout itself and draws in headless Chromium, which works the
// pictures out in software, so they come out the same on every machine with the
// same Playwright.
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import { createServer } from 'vite'
import { pictureDigest } from './picture-digest.mjs'

const clientRoot = join(dirname(fileURLToPath(import.meta.url)), '../..')
const pictureFolder = join(clientRoot, 'public/plants')
const versionFile = join(clientRoot, 'src/utils/plant/pictureVersion.ts')
const EXPECTED_COUNT = 178
const RENDER_TIMEOUT_MS = 60_000

async function renderPictures() {
  const server = await createServer({ root: clientRoot, logLevel: 'error', server: { port: 0, host: '127.0.0.1' } })
  await server.listen()
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage()
    await page.goto(new URL('/pictures.html', server.resolvedUrls.local[0]).href)
    await page.waitForFunction(() => window.plantPicturesDone, null, { timeout: RENDER_TIMEOUT_MS })
    return await page.evaluate(() => window.plantPictures)
  } finally {
    await browser.close()
    await server.close()
  }
}

function check(pictures) {
  const problems = []
  if (pictures.length !== EXPECTED_COUNT) problems.push(`expected ${EXPECTED_COUNT} pictures, got ${pictures.length}`)
  for (const { name, touches } of pictures) {
    if (touches) problems.push(`${name} reaches the edge of its frame: widen the frame in src/scene/picturePage.ts`)
  }
  return problems
}

const pictures = await renderPictures()
const problems = check(pictures)
if (problems.length > 0) {
  console.error('No pictures written:')
  for (const problem of problems) console.error(`  ${problem}`)
  process.exit(1)
}

mkdirSync(pictureFolder, { recursive: true })
const names = new Set(pictures.map(({ name }) => `${name}.webp`))
for (const file of readdirSync(pictureFolder)) {
  if (file.endsWith('.webp') && !names.has(file)) rmSync(join(pictureFolder, file))
}
for (const { name, picture } of pictures) {
  writeFileSync(join(pictureFolder, `${name}.webp`), Buffer.from(picture.split(',')[1], 'base64'))
}

const version = pictureDigest(pictureFolder)
writeFileSync(
  versionFile,
  `// Written by scripts/plant/render-pictures.mjs: a fingerprint of public/plants/,
// so a browser that kept an old picture asks for the new one.
export const PICTURE_VERSION = '${version}'
`,
)
console.log(`Wrote ${pictures.length} pictures to public/plants/ (version ${version})`)
