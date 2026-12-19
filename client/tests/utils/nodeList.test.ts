import { createElement, isValidElement } from 'react'
import { describe, expect, it } from 'vitest'
import { nodeList } from '../../src/utils/nodeList'

describe('nodeList', () => {
  it('drops falsy entries from an array', () => {
    expect(nodeList(['a', null, false, 'b'])).toEqual(['a', 'b'])
  })

  it('wraps a single node', () => {
    expect(nodeList('a')).toEqual(['a'])
  })

  it('returns an empty list for nothing', () => {
    expect(nodeList(null)).toEqual([])
    expect(nodeList(undefined)).toEqual([])
  })

  it('keys a lone element so it can render as a list item', () => {
    const [lone] = nodeList(createElement('span', null, 'Add'))
    expect(isValidElement(lone) && lone.key).toBeTruthy()
  })
})
