import { describe, expect, it } from 'vitest'
import type { Direction } from '../../src/utils/house/stepping'
import { canScrollWithin } from '../../src/utils/scroll'

// jsdom lays nothing out, so the list is given its sizes: 300px of rows in 100px.
function standList({ overflowY = 'auto', scrollTop = 0, scrollHeight = 300 } = {}) {
  document.body.innerHTML = '<div id="outer"><div id="region"><div id="list"><button></button></div></div></div>'
  const [outer, region, list] = ['outer', 'region', 'list'].map((id) => document.getElementById(id) as HTMLElement)
  list.style.overflowY = overflowY
  Object.defineProperties(list, { clientHeight: { value: 100 }, scrollHeight: { value: scrollHeight } })
  list.scrollTop = scrollTop
  return { outer, region, list }
}

function asks(region: Element, from: Element, direction: Direction): boolean {
  let answer = false
  const listener = (event: Event) => {
    answer = canScrollWithin(event, region, direction)
  }
  region.addEventListener('wheel', listener)
  from.dispatchEvent(new Event('wheel', { bubbles: true }))
  region.removeEventListener('wheel', listener)
  return answer
}

describe('canScrollWithin', () => {
  it.each([
    ['down from the top', 0, 1, true],
    ['not up from the top', 0, -1, false],
    ['both ways in the middle', 90, -1, true],
    ['not down from the end', 200, 1, false],
    ['not for the part pixel a zoomed page leaves', 199.5, 1, false],
  ] as const)('says a list under the pointer can go %s', (_case, scrollTop, direction, can) => {
    const { region, list } = standList({ scrollTop })
    expect(asks(region, list.firstElementChild as Element, direction)).toBe(can)
  })

  it('takes only what scrolls, and has more than it shows', () => {
    const clipped = standList({ overflowY: 'hidden' })
    expect(asks(clipped.region, clipped.list, 1)).toBe(false)

    const short = standList({ scrollHeight: 100 })
    expect(asks(short.region, short.list, 1)).toBe(false)
  })

  it('looks no further out than the region', () => {
    const { outer, region } = standList()
    outer.style.overflowY = 'auto'
    Object.defineProperties(outer, { clientHeight: { value: 100 }, scrollHeight: { value: 300 } })
    expect(asks(region, region, 1)).toBe(false)
  })
})
