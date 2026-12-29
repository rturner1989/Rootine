import { describe, expect, it } from 'vitest'
import { keepElement } from '../../src/utils/keepElement'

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
