import { describe, expect, it } from 'vitest'
import { routeDepth, routeDirection } from '../../src/utils/routeDepth'

describe('routeDepth', () => {
  it('puts the top-level tabs at depth 1', () => {
    for (const path of ['/', '/house', '/journal', '/encyclopedia', '/me']) {
      expect(routeDepth(path)).toBe(1)
    }
  })

  it('puts the detail pages at depth 2, whatever the id', () => {
    expect(routeDepth('/plants/42')).toBe(2)
    expect(routeDepth('/spaces/3/plants/42')).toBe(2)
    expect(routeDepth('/encyclopedia/species/7')).toBe(2)
  })

  it("puts a room and a plant's summary at Home's depth", () => {
    expect(routeDepth('/spaces/3')).toBe(1)
    expect(routeDepth('/plants/42/summary')).toBe(1)
  })

  it('ignores the query string and hash', () => {
    expect(routeDepth('/plants/42?tab=care')).toBe(2)
    expect(routeDepth('/house?view=list#top')).toBe(1)
  })

  it('tolerates a trailing slash', () => {
    expect(routeDepth('/plants/42/')).toBe(2)
    expect(routeDepth('/house/')).toBe(1)
  })
})

describe('routeDirection', () => {
  it('is forward when the next page sits deeper', () => {
    expect(routeDirection('/house', '/plants/42')).toBe('forward')
    expect(routeDirection('/encyclopedia', '/encyclopedia/species/7')).toBe('forward')
  })

  it('is back when the next page sits shallower', () => {
    expect(routeDirection('/plants/42', '/house')).toBe('back')
    expect(routeDirection('/encyclopedia/species/7', '/')).toBe('back')
  })

  it('is same between pages at the same depth', () => {
    expect(routeDirection('/', '/journal')).toBe('same')
    expect(routeDirection('/plants/1', '/plants/2')).toBe('same')
    expect(routeDirection('/plants/1', '/encyclopedia/species/3')).toBe('same')
  })

  it("is none between Home's addresses, and between the two of a plant's page", () => {
    expect(routeDirection('/', '/spaces/3')).toBe('none')
    expect(routeDirection('/spaces/3', '/plants/42/summary')).toBe('none')
    expect(routeDirection('/spaces/3/plants/42', '/plants/42')).toBe('none')
  })

  it('goes forward from a room to its plant, and back', () => {
    expect(routeDirection('/spaces/3', '/spaces/3/plants/42')).toBe('forward')
    expect(routeDirection('/spaces/3/plants/42', '/spaces/3')).toBe('back')
  })

  it('is none when only the query string or hash changes', () => {
    expect(routeDirection('/house', '/house?view=list')).toBe('none')
    expect(routeDirection('/house?view=grid', '/house?view=list')).toBe('none')
    expect(routeDirection('/plants/1', '/plants/1#notes')).toBe('none')
  })
})
