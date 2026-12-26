#!/usr/bin/env node
// Enforces the CLAUDE.md "Memoisation" rule that every component and hook
// compiles. The React Compiler skips a function it can't compile without a
// word, and that function's values then get a new identity every render.
// Biome has no React Compiler check, so this runs the compiler itself.
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { transformSync } from '@babel/core'
import reactCompiler from 'babel-plugin-react-compiler'

const clientRoot = join(dirname(fileURLToPath(import.meta.url)), '../..')
const SOURCE_FILE = /\.(ts|tsx|js|jsx)$/

// Files the compiler may skip, each with the reason it can't be compiled.
const ALLOWED_SKIPS = {
  'src/hooks/useFirstRunReveal.ts':
    'reads and clears a localStorage flag exactly once per mount; the ref is what makes it once',
}

function walk(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name)
    return entry.isDirectory() ? walk(path) : [path]
  })
}

const failures = []

for (const path of walk(join(clientRoot, 'src'))) {
  if (!SOURCE_FILE.test(path) || path.endsWith('.d.ts')) continue

  const file = relative(clientRoot, path)
  transformSync(readFileSync(path, 'utf8'), {
    filename: path,
    babelrc: false,
    configFile: false,
    parserOpts: { plugins: ['typescript', 'jsx'] },
    plugins: [
      [
        reactCompiler,
        {
          panicThreshold: 'none',
          logger: {
            logEvent(_filename, event) {
              if (event.kind !== 'CompileError' && event.kind !== 'PipelineError') return
              if (file in ALLOWED_SKIPS) return

              const line = event.fnLoc?.start?.line ?? '?'
              const reason = event.detail?.reason ?? event.detail?.options?.reason ?? 'unknown reason'
              failures.push(`${file}:${line}: ${reason}`)
            },
          },
        },
      ],
    ],
  })
}

if (failures.length > 0) {
  console.error('React Compiler skipped these (CLAUDE.md "Memoisation"):')
  for (const failure of [...new Set(failures)]) console.error(`  ${failure}`)
  process.exit(1)
}

console.log('React Compiler OK')
