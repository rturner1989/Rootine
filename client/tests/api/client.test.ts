import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import {
  getAccessToken,
  refreshAccessToken,
  request,
  setAccessToken,
  setSessionExpiredHandler,
} from '../../src/api/client'
import { RequestRejectedError } from '../../src/errors/RequestRejectedError'
import { UnauthorizedError } from '../../src/errors/UnauthorizedError'
import { ValidationError } from '../../src/errors/ValidationError'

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

describe('request — field validation errors', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('keeps every message a field failed on, not just the first', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse(422, {
          errors: { password: ["can't be blank", 'is too short (minimum is 8 characters)'], email: ['is invalid'] },
        }),
      ),
    )

    const failure = request('/api/v1/registration', z.unknown(), { method: 'POST' })

    await expect(failure).rejects.toBeInstanceOf(ValidationError)
    await expect(failure).rejects.toMatchObject({
      fields: {
        password: "can't be blank and is too short (minimum is 8 characters)",
        email: 'is invalid',
      },
    })
  })

  it('names a 4xx with no field-keyed errors, keeping its status and body', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse(410, { error: 'This link has expired' })),
    )

    const failure = request('/api/v1/password_resets/abc', z.unknown(), { method: 'PATCH' })

    await expect(failure).rejects.toBeInstanceOf(RequestRejectedError)
    await expect(failure).rejects.toMatchObject({
      status: 410,
      message: 'This link has expired',
      body: { error: 'This link has expired' },
    })
  })

  it('lists three or more messages as one clause', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse(422, { errors: { nickname: ['is taken', 'is too long', 'has spaces'] } })),
    )

    await expect(request('/api/v1/plants', z.unknown(), { method: 'POST' })).rejects.toMatchObject({
      fields: { nickname: 'is taken, is too long, and has spaces' },
    })
  })
})

describe('refreshAccessToken', () => {
  afterEach(() => {
    setAccessToken(null)
    vi.unstubAllGlobals()
  })

  it('shares one POST /token between concurrent callers', async () => {
    const fetchMock = vi.fn(async () => jsonResponse(200, { access_token: 'fresh-token' }))
    vi.stubGlobal('fetch', fetchMock)

    const tokens = await Promise.all([refreshAccessToken(), refreshAccessToken()])

    expect(tokens).toEqual(['fresh-token', 'fresh-token'])
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(getAccessToken()).toBe('fresh-token')
  })
})
