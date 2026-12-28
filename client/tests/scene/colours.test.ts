import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { COLOURS } from '../../src/scene/colours'

const css = readFileSync(resolve(__dirname, '../../src/globals.css'), 'utf8')
const themeBlock = css.split('@theme {')[1]?.split('\n}\n')[0] ?? ''

function cssColours(block: string, prefix: string): Record<string, string> {
  const pattern = new RegExp(`${prefix}([a-z0-9-]+):\\s*(#[0-9a-f]{6});`, 'g')
  return Object.fromEntries([...block.matchAll(pattern)].map((match) => [match[1], match[2]]))
}

const tokens = cssColours(themeBlock, '--color-')
const sceneOnly = cssColours(css, '--scene-')
const kebab = (name: string) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)

describe('scene colours', () => {
  it.each(Object.entries(COLOURS))('%s matches its stylesheet colour', (name, value) => {
    const stylesheetValue = tokens[kebab(name)] ?? sceneOnly[kebab(name)]

    expect(stylesheetValue, `no --color-${kebab(name)} or --scene-${kebab(name)} in globals.css`).toBeDefined()
    expect(value, name).toBe(stylesheetValue)
  })

  it('names every --scene- colour in the scene', () => {
    const named = new Set(Object.keys(COLOURS).map(kebab))

    expect(Object.keys(sceneOnly).filter((name) => !named.has(name))).toEqual([])
  })

  it('keeps scene colours that have an app token out of the scene block', () => {
    expect(Object.keys(sceneOnly).filter((name) => name in tokens)).toEqual([])
  })
})
