import { describe, expect, it } from 'vitest'
import { isFocusableElement } from '../../src/utils/isFocusableElement'

describe('isFocusableElement', () => {
  it('accepts HTML and SVG elements, and turns away one with no focus method', () => {
    expect(isFocusableElement(document.createElement('button'))).toBe(true)
    expect(
      isFocusableElement(Object.assign(document.createElementNS('http://www.w3.org/2000/svg', 'a'), { focus() {} })),
    ).toBe(true)
    expect(isFocusableElement(document.createElementNS('urn:example', 'thing'))).toBe(false)
  })
})
