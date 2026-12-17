import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { shouldRetryQuery } from '../../src/api/queryRetry'
import { NetworkError } from '../../src/errors/NetworkError'
import { NotFoundError } from '../../src/errors/NotFoundError'
import { RateLimitError } from '../../src/errors/RateLimitError'
import { RequestRejectedError } from '../../src/errors/RequestRejectedError'
import { ResponseShapeError } from '../../src/errors/ResponseShapeError'
import { ServerError } from '../../src/errors/ServerError'
import { UnauthorizedError } from '../../src/errors/UnauthorizedError'
import { ValidationError } from '../../src/errors/ValidationError'

describe('shouldRetryQuery', () => {
  it.each([
    ['a network failure', new NetworkError()],
    ['a 500', new ServerError()],
    ['a 503', new ServerError(undefined, 503)],
  ])('retries %s once', (_label, error) => {
    expect(shouldRetryQuery(0, error)).toBe(true)
    expect(shouldRetryQuery(1, error)).toBe(false)
  })

  it.each([
    ['a 404', new NotFoundError()],
    ['a 401', new UnauthorizedError()],
    ['a 429', new RateLimitError()],
    ['a rejected 400', new RequestRejectedError(400)],
    ['a non-field 422', new RequestRejectedError(422)],
    ['a field-keyed 422', new ValidationError({ name: "can't be blank" })],
    ['a response that fails its schema', new ResponseShapeError('/api/v1/plants', new Error('bad shape'))],
    ['a bare Zod error', new z.ZodError([])],
  ])('never retries %s', (_label, error) => {
    expect(shouldRetryQuery(0, error)).toBe(false)
  })
})
