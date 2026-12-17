import { attempt } from '../../src/utils/attempt'

describe('attempt', () => {
  it('returns null when the run resolves', async () => {
    expect(await attempt(async () => 'done')).toBeNull()
  })

  it('returns what the run threw', async () => {
    const error = new Error('boom')
    expect(await attempt(async () => Promise.reject(error))).toEqual({ error })
  })
})
