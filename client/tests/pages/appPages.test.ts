import { describe, expect, it } from 'vitest'
import { preloadAppPages } from '../../src/pages/appPages'

describe('preloadAppPages', () => {
  it('fetches every signed-in page module', async () => {
    const results = (await preloadAppPages()) as PromiseSettledResult<unknown>[]

    expect(results).toHaveLength(7)
    expect(results.every((result) => result.status === 'fulfilled')).toBe(true)
  })
})
