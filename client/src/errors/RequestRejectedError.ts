/**
 * RequestRejectedError — thrown when the server refuses a request with a 4xx
 * that has no more specific class: a 400, 403, 409, the reset flow's 410
 * (link expired), or a 422 whose body isn't field-keyed.
 *
 * The request reached the server and will be refused the same way again, so
 * it's never retried. `status` tells the cases apart; `body` keeps the
 * server's JSON for a caller that needs more than the message.
 */
export class RequestRejectedError extends Error {
  status: number
  body: unknown

  constructor(status: number, message?: string, body: unknown = {}) {
    super(message ?? `Request failed: ${status}`)
    this.name = 'RequestRejectedError'
    this.status = status
    this.body = body
  }
}
