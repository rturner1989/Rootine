import { z } from 'zod'
import { ResponseShapeError } from '../errors/ResponseShapeError'
import { isStatusError } from '../errors/StatusError'

// One retry rides out a network blip or a 5xx. A 4xx or a payload that
// fails its schema comes back the same the second time, so retrying only
// holds up the error state.
export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  if (error instanceof ResponseShapeError || error instanceof z.ZodError) return false
  if (isStatusError(error) && error.status >= 400 && error.status < 500) return false

  return failureCount < 1
}
