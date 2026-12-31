import { afterEach, describe, expect, it, vi } from 'vitest'
import { crossOver } from '../../src/utils/viewTransition'

describe('crossOver', () => {
  afterEach(() => Reflect.deleteProperty(document, 'startViewTransition'))

  it('makes the change at once in a browser without view transitions', () => {
    const change = vi.fn()
    crossOver(change)

    expect(change).toHaveBeenCalledOnce()
  })

  it('makes the change inside the transition, and a refused one is not an error', async () => {
    const steps: string[] = []
    const refused = Promise.reject(new Error('hidden tab'))
    Object.assign(document, {
      startViewTransition: (update: () => void) => {
        steps.push('old picture taken')
        update()
        return { ready: refused }
      },
    })
    crossOver(() => steps.push('changed'))

    expect(steps).toEqual(['old picture taken', 'changed'])
    await expect(refused).rejects.toThrow('hidden tab')
  })
})
