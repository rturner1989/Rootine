import { z } from 'zod'
import { NotFoundError } from '../errors/NotFoundError'
import { RateLimitError } from '../errors/RateLimitError'
import { RequestRejectedError } from '../errors/RequestRejectedError'
import { ResponseShapeError } from '../errors/ResponseShapeError'
import { UnauthorizedError } from '../errors/UnauthorizedError'
import { ValidationError } from '../errors/ValidationError'

const CLIENT_ERROR_CLASSES = [RequestRejectedError, ValidationError, NotFoundError, UnauthorizedError, RateLimitError]

// One retry rides out a network blip or a 5xx. A 4xx or a payload that
// fails its schema comes back the same the second time, so retrying only
// holds up the error state.
export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  if (error instanceof ResponseShapeError || error instanceof z.ZodError) return false
  if (CLIENT_ERROR_CLASSES.some((errorClass) => error instanceof errorClass)) return false

  return failureCount < 1
}
