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
})
