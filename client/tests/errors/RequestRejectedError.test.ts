import { describe, expect, it } from 'vitest'
import { RequestRejectedError } from '../../src/errors/RequestRejectedError'

describe('RequestRejectedError', () => {
  it('is an Error subclass', () => {
    const err = new RequestRejectedError(410)
    expect(err).toBeInstanceOf(Error)
    expect(err).toBeInstanceOf(RequestRejectedError)
  })

  it('keeps the status and the server body', () => {
    const err = new RequestRejectedError(410, 'Link expired', { error: 'Link expired' })
    expect(err.status).toBe(410)
    expect(err.body).toEqual({ error: 'Link expired' })
  })

  it('falls back to a message naming the status', () => {
    expect(new RequestRejectedError(403).message).toBe('Request failed: 403')
  })

  it('sets name to "RequestRejectedError"', () => {
    expect(new RequestRejectedError(400).name).toBe('RequestRejectedError')
  })
})
