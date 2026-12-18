import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { request, setAccessToken, setSessionExpiredHandler } from '../../src/api/client'
import { UnauthorizedError } from '../../src/errors/UnauthorizedError'

function jsonResponse(status: number, body: unknown = {}) {
  return { ok: status >= 200 && status < 300, status, json: async () => body } as Response
}

describe('request — session expiry', () => {
  const onSessionExpired = vi.fn()

  beforeEach(() => {
    setAccessToken('stale-token')
    setSessionExpiredHandler(onSessionExpired)
  })

  afterEach(() => {
    setSessionExpiredHandler(null)
    setAccessToken(null)
    onSessionExpired.mockReset()
    vi.unstubAllGlobals()
  })

  it('reports an expired session when the refresh is rejected', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse(401)),
    )

    const failure = request('/api/v1/plants', z.unknown())

    await expect(failure).rejects.toBeInstanceOf(UnauthorizedError)
    await expect(failure).rejects.toThrow(new UnauthorizedError().message)
    expect(onSessionExpired).toHaveBeenCalledTimes(1)
  })

  it('does not report an expiry when the refresh fails for another reason', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (path: string) => (path === '/api/v1/token' ? jsonResponse(503) : jsonResponse(401))),
    )

    await expect(request('/api/v1/plants', z.unknown())).rejects.toBeInstanceOf(UnauthorizedError)
    expect(onSessionExpired).not.toHaveBeenCalled()
  })

  it('does not report an expiry for a 401 on a request made without a session', async () => {
    setAccessToken(null)
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse(401, { error: 'Invalid email or password' })),
    )

    await expect(request('/api/v1/session', z.unknown(), { method: 'POST' })).rejects.toThrow(
      'Invalid email or password',
    )
    expect(onSessionExpired).not.toHaveBeenCalled()
  })

  it('retries with the refreshed token when the refresh succeeds', async () => {
    const fetchMock = vi.fn(async (path: string, init?: RequestInit) => {
      if (path === '/api/v1/token') return jsonResponse(200, { access_token: 'fresh-token' })
      const authorization = (init?.headers as Record<string, string>).Authorization
      return authorization === 'Bearer fresh-token' ? jsonResponse(200, { ok: true }) : jsonResponse(401)
    })
    vi.stubGlobal('fetch', fetchMock)

    await expect(request('/api/v1/plants', z.object({ ok: z.boolean() }))).resolves.toEqual({ ok: true })
    expect(onSessionExpired).not.toHaveBeenCalled()
  })
})
