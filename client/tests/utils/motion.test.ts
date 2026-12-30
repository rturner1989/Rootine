import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { DURATION, EASE, fadeOnly, TRANSITION } from '../../src/utils/motion'

const css = readFileSync(resolve(__dirname, '../../src/globals.css'), 'utf8')

function cssTokens(pattern: RegExp): Record<string, string> {
  return Object.fromEntries([...css.matchAll(pattern)].map((match) => [match[1], match[2]]))
}

const cssDurations = cssTokens(/--transition-duration-([a-z]+):\s*([^;]+);/g)
const cssEasings = cssTokens(/--ease-([a-z]+):\s*(cubic-bezier\([^)]*\));/g)

describe('motion tokens', () => {
  it('defines the same durations in CSS (ms) and Motion (s)', () => {
    const motionInMs = Object.fromEntries(
      Object.entries(DURATION).map(([name, seconds]) => [name, `${Math.round(seconds * 1000)}ms`]),
    )

    expect(cssDurations).toEqual(motionInMs)
  })

  it('defines the same easing curves in CSS and Motion', () => {
    const motionCurves = Object.fromEntries(
      Object.entries(EASE).map(([name, points]) => [name, `cubic-bezier(${points.join(', ')})`]),
    )

    expect(cssEasings).toEqual(motionCurves)
  })

  it('keeps every Motion duration in seconds, never milliseconds', () => {
    for (const seconds of Object.values(DURATION)) {
      expect(seconds).toBeGreaterThan(0)
      expect(seconds).toBeLessThan(1)
    }
  })

  it('runs every exit one duration shorter than its entry', () => {
    expect(TRANSITION.standardExit.duration).toBeLessThan(TRANSITION.standard.duration)
    expect(TRANSITION.largeExit.duration).toBeLessThan(TRANSITION.large.duration)
  })

  it("fades a surface in place under reduced motion, on the surface's own timing", () => {
    const surface = {
      initial: { opacity: 0, y: 16 },
      animate: { opacity: 1, y: 0 },
      exit: { opacity: 0, y: 16, transition: TRANSITION.largeExit },
      transition: TRANSITION.large,
    }

    expect(fadeOnly(surface)).toEqual({
      initial: { opacity: 0 },
      animate: { opacity: 1 },
      exit: { opacity: 0, transition: TRANSITION.largeExit },
      transition: TRANSITION.large,
    })
  })
})

// An inset shadow can't animate into an outer one, so the first layer has to be
// inset both at rest and on hover, or the hover jumps.
describe('hover shadows', () => {
  it.each(['action-paper', 'plant-tile'])('%s starts with an inset layer in both states', (name) => {
    const block = css.split(`@utility ${name} {`)[1]?.split('\n}\n')[0] ?? ''
    const [atRest = '', onHover = ''] = block.split(/&:hover[^{]*\{/)

    expect(atRest).toMatch(/box-shadow:\s*inset/)
    expect(onHover).toMatch(/^\s*box-shadow:\s*inset/)
  })
})
