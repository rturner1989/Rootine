import { afterEach, describe, expect, it, vi } from 'vitest'
import { canDrawHouse } from '../../../src/utils/house/canDraw'

function giveContext(context: unknown) {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as never)
}

describe('canDrawHouse', () => {
  afterEach(() => vi.restoreAllMocks())

  it('is yes with WebGL2, and lets the context it asked with go', () => {
    const loseContext = vi.fn()
    giveContext({ getExtension: () => ({ loseContext }) })

    expect(canDrawHouse()).toBe(true)
    expect(loseContext).toHaveBeenCalledOnce()
  })

  it('is no without it', () => {
    giveContext(null)

    expect(canDrawHouse()).toBe(false)
  })
})
