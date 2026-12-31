import { describe, expect, it } from 'vitest'
import { keepElement, keepNewest } from '../../src/utils/keepElement'

describe('keepElement', () => {
  it('holds an element under its key while it is on the page, and lets it go after', () => {
    const elements = new Map<string, HTMLElement>()
    const heading = document.createElement('h2')

    keepElement(elements, '3:7', heading)
    expect(elements.get('3:7')).toBe(heading)

    keepElement(elements, '3:7', null)
    expect(elements.has('3:7')).toBe(false)
  })

  it("lets go of one element without touching another's", () => {
    const elements = new Map<string, HTMLElement>()
    const arriving = document.createElement('button')
    keepElement(elements, '1:7', document.createElement('button'))
    keepElement(elements, '2:7', arriving)

    keepElement(elements, '1:7', null)
    expect([...elements.values()]).toEqual([arriving])
  })
})

describe('keepNewest', () => {
  it('holds the newest copy, whichever of the two leaves first', () => {
    const ref = { current: null as HTMLElement | null }
    const [old, arriving] = [document.createElement('h1'), document.createElement('h1')]

    const letGoOfOld = keepNewest(ref, old)
    const letGoOfArriving = keepNewest(ref, arriving)
    letGoOfOld()
    expect(ref.current).toBe(arriving)

    letGoOfArriving()
    expect(ref.current).toBeNull()
  })
})
