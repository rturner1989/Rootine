import { defaultScheduler, notifyManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, renderHook, screen, waitFor } from '@testing-library/react'
import { act, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { refreshAccessToken, request, setAccessToken, type setSessionExpiredHandler } from '../../src/api/client'
import { queryKeys } from '../../src/api/queryKeys'
import { AuthProvider } from '../../src/context/AuthContext'
import { ToastProvider, useToast } from '../../src/context/ToastContext'
import { VisitProvider } from '../../src/context/VisitContext'
import { UnauthorizedError } from '../../src/errors/UnauthorizedError'
import { useAuth } from '../../src/hooks/useAuth'
import { useProfile } from '../../src/hooks/useProfile'
import { useVisit } from '../../src/hooks/useVisit'
import type { AuthResponse } from '../../src/types/auth'
import { authResponseSchema } from '../../src/types/auth'
import { type User, userSchema } from '../../src/types/user'
import { statsFixture } from '../helpers/user'

// The token lives in a real variable so getAccessToken reflects login and
// logout: AuthContext only writes a profile into the cache while signed in.
let mockAccessToken: string | null = null
let sessionExpiredHandler: (() => void) | null = null
vi.mock('../../src/api/client', () => ({
  request: vi.fn<typeof request>(),
  refreshAccessToken: vi.fn<typeof refreshAccessToken>(),
  setAccessToken: vi.fn<typeof setAccessToken>((token) => {
    mockAccessToken = token
  }),
  getAccessToken: vi.fn(() => mockAccessToken),
  setSessionExpiredHandler: vi.fn<typeof setSessionExpiredHandler>((handler) => {
    sessionExpiredHandler = handler
  }),
}))

const mockedRequest = vi.mocked(request)
const mockedSetAccessToken = vi.mocked(setAccessToken)
const mockedRefreshAccessToken = vi.mocked(refreshAccessToken)

function logoutRequestCount() {
  return mockedRequest.mock.calls.filter(
    ([path, , options]) => path === '/api/v1/session' && options?.method === 'DELETE',
  ).length
}

let queryClient: QueryClient

function wrapper({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <VisitProvider>
          <AuthProvider>{children}</AuthProvider>
        </VisitProvider>
      </ToastProvider>
    </QueryClientProvider>
  )
}

const SESSION_HINT_KEY = 'plantcare:session-hint'

// Every userSchema field beyond id/email/name, matching a fresh,
// never-onboarded account's defaults: User#as_json's field list
// (api/app/models/user.rb) and db/schema.rb's column defaults
// (notify_* true, onboarding_step_reached 0, timezone "UTC", home_view
// "house", pinned_entry_kinds empty, the rest nullable with no default).
// userSchema has no optional fields, so a fixture missing any of these fails
// `.parse()` the same way a real response missing them would.
const BASE_USER_FIELDS = {
  timezone: 'UTC',
  onboarded: false,
  onboarding_intent: null,
  onboarding_step_reached: 0,
  avatar_url: null,
  latitude: null,
  longitude: null,
  location_label: 'Greenwich (default)',
  location_is_default: true,
  notify_care_reminders: true,
  notify_achievements: true,
  joined_on: '2026-01-15',
  home_view: 'house',
  pinned_entry_kinds: [],
  stats: statsFixture(),
} satisfies Partial<User>

// Pinned so the suite doesn't depend on the machine's zone: a mismatch with
// a fixture's timezone adds a profile PATCH to every sign-in.
const realResolvedOptions = Intl.DateTimeFormat.prototype.resolvedOptions

function stubBrowserTimeZone(timeZone: string) {
  vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockImplementation(function (this: Intl.DateTimeFormat) {
    return { ...realResolvedOptions.call(this), timeZone }
  })
}

describe('AuthContext', () => {
  beforeEach(() => {
    // Default: no session hint in localStorage, so the AuthProvider skips the
    // refresh probe on mount and resolves to anonymous immediately. Tests that
    // want to exercise the refresh flow set the hint explicitly.
    localStorage.clear()
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 401 }))
    stubBrowserTimeZone('UTC')
  })

  afterEach(() => {
    localStorage.clear()
    vi.unstubAllGlobals()
    mockedRequest.mockReset()
    mockedSetAccessToken.mockReset()
    mockedRefreshAccessToken.mockReset()
    vi.restoreAllMocks()
  })

  describe('useAuth hook', () => {
    it('throws when used outside an AuthProvider', () => {
      // Suppress React's error-boundary warning in test output
      const originalError = console.error
      console.error = vi.fn()

      function BadComponent() {
        useAuth()
        return null
      }

      expect(() => render(<BadComponent />)).toThrow('useAuth must be used within an AuthProvider')

      console.error = originalError
    })
  })

  describe('initial session restore', () => {
    it('skips the refresh probe entirely when no session hint is set', async () => {
      const { result } = renderHook(() => useAuth(), { wrapper })
      await waitFor(() => expect(result.current.loading).toBe(false))

      expect(result.current.user).toBeNull()
      expect(mockedRefreshAccessToken).not.toHaveBeenCalled()
    })

    it('clears a stale hint when the shared refresh is rejected', async () => {
      localStorage.setItem(SESSION_HINT_KEY, 'true')
      mockedRefreshAccessToken.mockRejectedValue(new UnauthorizedError())

      const { result } = renderHook(() => useAuth(), { wrapper })
      await waitFor(() => expect(result.current.loading).toBe(false))

      expect(result.current.user).toBeNull()
      expect(mockedRefreshAccessToken).toHaveBeenCalledTimes(1)
      expect(localStorage.getItem(SESSION_HINT_KEY)).toBeNull()
    })

    it('restores the session through the shared refresh, never its own POST /token', async () => {
      localStorage.setItem(SESSION_HINT_KEY, 'true')
      const restoredUser = { ...BASE_USER_FIELDS, id: 1, email: 'restored@example.com', name: 'Restored User' }
      const fetchSpy = vi.fn()
      vi.stubGlobal('fetch', fetchSpy)
      mockedRefreshAccessToken.mockImplementation(async () => {
        mockAccessToken = 'fresh-token'
        return 'fresh-token'
      })
      mockedRequest.mockImplementation(async (path) => {
        if (path === '/api/v1/profile') return restoredUser
        throw new Error(`unexpected request ${path}`)
      })

      const { result } = renderHook(() => useAuth(), { wrapper })

      await waitFor(() => {
        expect(result.current.user).toEqual(restoredUser)
      })
      expect(result.current.loading).toBe(false)
      expect(mockedRefreshAccessToken).toHaveBeenCalledTimes(1)
      expect(fetchSpy).not.toHaveBeenCalled()
      expect(localStorage.getItem(SESSION_HINT_KEY)).toBe('true')
    })

    it('leaves user=null but keeps the hint when the profile fetch fails after refresh', async () => {
      localStorage.setItem(SESSION_HINT_KEY, 'true')
      mockedRefreshAccessToken.mockResolvedValue('fresh-token')
      mockedRequest.mockRejectedValue(new Error('Request failed: 500'))

      const { result } = renderHook(() => useAuth(), { wrapper })
      await waitFor(() => expect(result.current.loading).toBe(false))
      expect(result.current.user).toBeNull()
      expect(mockedSetAccessToken).toHaveBeenCalledWith(null)
      expect(localStorage.getItem(SESSION_HINT_KEY)).toBe('true')
    })

    // A reload while the restore's POST /token is in flight aborts the fetch;
    // the next page load must still try the cookie.
    it('keeps the hint when the refresh request is aborted or never reaches the server', async () => {
      localStorage.setItem(SESSION_HINT_KEY, 'true')
      mockedRefreshAccessToken.mockRejectedValue(new TypeError('Failed to fetch'))

      const { result } = renderHook(() => useAuth(), { wrapper })
      await waitFor(() => expect(result.current.loading).toBe(false))
      expect(result.current.user).toBeNull()
      expect(localStorage.getItem(SESSION_HINT_KEY)).toBe('true')
    })
  })

  describe('login', () => {
    it('updates user state, stores the access token, and sets the session hint on success', async () => {
      const loggedInUser = { ...BASE_USER_FIELDS, id: 1, email: 'test@example.com', name: 'Test User' }
      mockedRequest.mockResolvedValueOnce({
        access_token: 'login-token',
        user: loggedInUser,
      } satisfies AuthResponse)

      const { result } = renderHook(() => useAuth(), { wrapper })
      await waitFor(() => expect(result.current.loading).toBe(false))

      await act(async () => {
        await result.current.login('test@example.com', 'password')
      })

      // user now derives from the ['profile'] cache, so it lands on the
      // next tick after the seed rather than synchronously.
      await waitFor(() => expect(result.current.user).toEqual(loggedInUser))
      expect(mockedSetAccessToken).toHaveBeenCalledWith('login-token')
      expect(mockedRequest).toHaveBeenCalledWith('/api/v1/session', authResponseSchema, {
        method: 'POST',
        body: JSON.stringify({ session: { email: 'test@example.com', password: 'password' } }),
      })
      expect(localStorage.getItem(SESSION_HINT_KEY)).toBe('true')
    })

    it('throws and leaves user state unchanged when login fails', async () => {
      mockedRequest.mockRejectedValueOnce(new Error('Invalid email or password'))

      const { result } = renderHook(() => useAuth(), { wrapper })
      await waitFor(() => expect(result.current.loading).toBe(false))

      await act(async () => {
        await expect(result.current.login('test@example.com', 'wrong')).rejects.toThrow('Invalid email or password')
      })

      expect(result.current.user).toBeNull()
    })
  })

  describe('timezone sync', () => {
    it("saves the browser's timezone after sign-in when the profile has another", async () => {
      stubBrowserTimeZone('Europe/London')
      const loggedInUser = { ...BASE_USER_FIELDS, id: 1, email: 'test@example.com', name: 'Test User' }
      const londonUser = { ...loggedInUser, timezone: 'Europe/London' }
      mockedRequest
        .mockResolvedValueOnce({ access_token: 'login-token', user: loggedInUser } satisfies AuthResponse)
        .mockResolvedValueOnce(londonUser)

      const { result } = renderHook(() => useAuth(), { wrapper })
      await waitFor(() => expect(result.current.loading).toBe(false))
      await act(async () => {
        await result.current.login('test@example.com', 'password')
      })

      expect(mockedRequest).toHaveBeenCalledWith('/api/v1/profile', userSchema, {
        method: 'PATCH',
        body: JSON.stringify({ user: { timezone: 'Europe/London' } }),
      })
      await waitFor(() => expect(result.current.user?.timezone).toBe('Europe/London'))
    })

    it('sends nothing when the profile already has the browser timezone', async () => {
      const loggedInUser = { ...BASE_USER_FIELDS, id: 1, email: 'test@example.com', name: 'Test User' }
      mockedRequest.mockResolvedValueOnce({ access_token: 'login-token', user: loggedInUser } satisfies AuthResponse)

      const { result } = renderHook(() => useAuth(), { wrapper })
      await waitFor(() => expect(result.current.loading).toBe(false))
      await act(async () => {
        await result.current.login('test@example.com', 'password')
      })

      expect(mockedRequest).toHaveBeenCalledTimes(1)
    })

    it('saves it on session restore too, and a failed save still signs the user in', async () => {
      stubBrowserTimeZone('Asia/Tokyo')
      localStorage.setItem(SESSION_HINT_KEY, 'true')
      const restoredUser = { ...BASE_USER_FIELDS, id: 1, email: 'restored@example.com', name: 'Restored User' }
      mockedRefreshAccessToken.mockImplementation(async () => {
        mockAccessToken = 'fresh-token'
        return 'fresh-token'
      })
      mockedRequest.mockImplementation(async (path, _schema, options) => {
        if (path === '/api/v1/profile' && !options) return restoredUser
        throw new Error('Network down')
      })

      const { result } = renderHook(() => useAuth(), { wrapper })

      await waitFor(() => expect(result.current.loading).toBe(false))
      expect(mockedRequest).toHaveBeenCalledWith('/api/v1/profile', userSchema, {
        method: 'PATCH',
        body: JSON.stringify({ user: { timezone: 'Asia/Tokyo' } }),
      })
      expect(result.current.user).toEqual(restoredUser)
    })
  })

  describe('register', () => {
    it('updates user state on successful registration', async () => {
      const registeredUser = { ...BASE_USER_FIELDS, id: 2, email: 'new@example.com', name: 'New User' }
      mockedRequest.mockResolvedValueOnce({
        access_token: 'register-token',
        user: registeredUser,
      } satisfies AuthResponse)

      const { result } = renderHook(() => useAuth(), { wrapper })
      await waitFor(() => expect(result.current.loading).toBe(false))

      await act(async () => {
        await result.current.register('New User', 'new@example.com', 'password', 'password')
      })

      await waitFor(() => expect(result.current.user).toEqual(registeredUser))
      expect(mockedSetAccessToken).toHaveBeenCalledWith('register-token')
      expect(mockedRequest).toHaveBeenCalledWith('/api/v1/registration', authResponseSchema, {
        method: 'POST',
        body: JSON.stringify({
          user: {
            name: 'New User',
            email: 'new@example.com',
            password: 'password',
            password_confirmation: 'password',
          },
        }),
      })
    })

    it('throws and leaves user state unchanged when registration fails', async () => {
      mockedRequest.mockRejectedValueOnce(new Error('Email already taken'))

      const { result } = renderHook(() => useAuth(), { wrapper })
      await waitFor(() => expect(result.current.loading).toBe(false))

      await act(async () => {
        await expect(result.current.register('New User', 'dup@example.com', 'pw', 'pw')).rejects.toThrow(
          'Email already taken',
        )
      })

      expect(result.current.user).toBeNull()
    })
  })

  describe('logout', () => {
    // React Query delivers cache changes to observers on a setTimeout(0),
    // and act() settles on setImmediate, so which lands first is a Node
    // event-loop race. Pushing notifications later makes every run lose
    // it: an assertion that reads user without waiting fails here every
    // time instead of once in a while on a busy CI runner.
    beforeEach(() => {
      notifyManager.setScheduler((callback) => setTimeout(callback, 25))
    })

    afterEach(() => {
      notifyManager.setScheduler(defaultScheduler)
    })

    async function loginAsTestUser(result: { current: ReturnType<typeof useAuth> }) {
      mockedRequest.mockResolvedValueOnce({
        access_token: 'token',
        user: { ...BASE_USER_FIELDS, id: 1, email: 'test@example.com', name: 'Test' },
      } satisfies AuthResponse)
      await act(async () => {
        await result.current.login('test@example.com', 'pw')
      })
      await waitFor(() => expect(result.current.user).not.toBeNull())
    }

    it('clears user state, access token, and session hint on successful logout', async () => {
      const { result } = renderHook(() => useAuth(), { wrapper })
      await waitFor(() => expect(result.current.loading).toBe(false))
      await loginAsTestUser(result)
      await waitFor(() => expect(result.current.user).not.toBeNull())
      expect(localStorage.getItem(SESSION_HINT_KEY)).toBe('true')

      // 204 No Content — request() resolves z.void() calls with undefined.
      mockedRequest.mockResolvedValueOnce(undefined)
      await act(async () => {
        await result.current.logout()
      })

      await waitFor(() => expect(result.current.user).toBeNull())
      expect(mockedRequest).toHaveBeenCalledWith('/api/v1/session', expect.anything(), { method: 'DELETE' })
      expect(mockedSetAccessToken).toHaveBeenLastCalledWith(null)
      expect(localStorage.getItem(SESSION_HINT_KEY)).toBeNull()
    })

    it('clears the query cache on logout so cached data cannot leak to the next user', async () => {
      queryClient.setQueryData(queryKeys.spaces.all, [{ id: 1, name: 'Kitchen' }])
      const { result } = renderHook(() => useAuth(), { wrapper })
      await waitFor(() => expect(result.current.loading).toBe(false))
      await loginAsTestUser(result)

      mockedRequest.mockResolvedValueOnce(undefined)
      await act(async () => {
        await result.current.logout()
      })

      expect(queryClient.getQueryData(queryKeys.spaces.all)).toBeUndefined()
    })

    it("takes the account's toasts away, so no Retry is left for the next person", async () => {
      const { result } = renderHook(() => ({ auth: useAuth(), toast: useToast() }), { wrapper })
      await waitFor(() => expect(result.current.auth.loading).toBe(false))
      act(() => {
        result.current.toast.error("Couldn't log watering for Monty", { action: { label: 'Retry', onClick: () => {} } })
      })
      expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument()

      mockedRequest.mockResolvedValueOnce(undefined)
      await act(async () => {
        await result.current.auth.logout()
      })
      await waitFor(() => expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument())
    })

    it('retries a failed logout request once', async () => {
      const { result } = renderHook(() => useAuth(), { wrapper })
      await waitFor(() => expect(result.current.loading).toBe(false))
      await loginAsTestUser(result)

      mockedRequest.mockRejectedValueOnce(new Error('Network error')).mockResolvedValueOnce(undefined)
      let serverSessionClosed: boolean | undefined
      await act(async () => {
        serverSessionClosed = await result.current.logout()
      })

      expect(serverSessionClosed).toBe(true)
      expect(logoutRequestCount()).toBe(2)
    })

    it('still clears client state but reports the server session open when both attempts fail', async () => {
      const { result } = renderHook(() => useAuth(), { wrapper })
      await waitFor(() => expect(result.current.loading).toBe(false))
      await loginAsTestUser(result)

      mockedRequest.mockRejectedValueOnce(new Error('Network error')).mockRejectedValueOnce(new Error('Network error'))
      let serverSessionClosed: boolean | undefined
      await act(async () => {
        serverSessionClosed = await result.current.logout()
      })

      expect(serverSessionClosed).toBe(false)
      await waitFor(() => expect(result.current.user).toBeNull())
      expect(mockedSetAccessToken).toHaveBeenLastCalledWith(null)
    })

    it('counts a 401 from logout as a closed session, without retrying', async () => {
      const { result } = renderHook(() => useAuth(), { wrapper })
      await waitFor(() => expect(result.current.loading).toBe(false))
      await loginAsTestUser(result)

      mockedRequest.mockRejectedValueOnce(new UnauthorizedError())
      let serverSessionClosed: boolean | undefined
      await act(async () => {
        serverSessionClosed = await result.current.logout()
      })

      expect(serverSessionClosed).toBe(true)
      expect(logoutRequestCount()).toBe(1)
    })

    // A profile save in flight at logout must not write the user back: the
    // cache would show them signed in with no access token.
    it('drops a profile save that lands after logout', async () => {
      const { result } = renderHook(() => useAuth(), { wrapper })
      await waitFor(() => expect(result.current.loading).toBe(false))
      await loginAsTestUser(result)

      let resolveSave: (profile: User) => void = () => {}
      mockedRequest.mockReturnValueOnce(
        new Promise<User>((resolve) => {
          resolveSave = resolve
        }),
      )
      let pendingSave: Promise<unknown> = Promise.resolve()
      act(() => {
        pendingSave = result.current.updateUser({ name: 'Renamed' })
      })

      mockedRequest.mockResolvedValueOnce(undefined)
      await act(async () => {
        await result.current.logout()
      })
      await act(async () => {
        resolveSave({ ...BASE_USER_FIELDS, id: 1, email: 'test@example.com', name: 'Renamed' })
        await pendingSave
      })

      await waitFor(() => expect(result.current.user).toBeNull())
      expect(queryClient.getQueryData(queryKeys.profile)).toBeUndefined()
    })

    it('does not let a profile fetch already in flight sign the user back in', async () => {
      const signedInUser = { ...BASE_USER_FIELDS, id: 1, email: 'test@example.com', name: 'Test' }
      let resolveProfileFetch: (profile: User) => void = () => {}
      mockedRequest.mockReturnValueOnce(
        new Promise<User>((resolve) => {
          resolveProfileFetch = resolve
        }),
      )
      const { result } = renderHook(() => ({ auth: useAuth(), profile: useProfile() }), { wrapper })
      await waitFor(() => expect(mockedRequest).toHaveBeenCalledWith('/api/v1/profile', userSchema))

      mockedRequest.mockResolvedValueOnce(undefined)
      await act(async () => {
        await result.current.auth.logout()
      })
      await act(async () => {
        resolveProfileFetch(signedInUser)
      })

      await waitFor(() => expect(result.current.profile.isFetching).toBe(false))
      expect(result.current.auth.user).toBeNull()
      expect(queryClient.getQueryData(queryKeys.profile)).not.toEqual(signedInUser)
    })
  })

  describe('a page brought back from memory', () => {
    const firstUser = { ...BASE_USER_FIELDS, id: 1, email: 'first@example.com', name: 'First' }
    const secondUser = { ...BASE_USER_FIELDS, id: 2, email: 'second@example.com', name: 'Second' }

    function showPage({ persisted }: { persisted: boolean }) {
      act(() => {
        window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted }))
      })
    }

    async function signedInAsFirstUser() {
      const { result } = renderHook(() => useAuth(), { wrapper })
      await waitFor(() => expect(result.current.loading).toBe(false))
      mockedRequest.mockResolvedValueOnce({ access_token: 'token', user: firstUser } satisfies AuthResponse)
      await act(async () => {
        await result.current.login('first@example.com', 'pw')
      })
      await waitFor(() => expect(result.current.user).toEqual(firstUser))
      queryClient.setQueryData(queryKeys.spaces.all, [{ id: 1, name: 'Kitchen' }])
      return result
    }

    it('is signed out, with nothing cached, when someone logged out since', async () => {
      const result = await signedInAsFirstUser()
      localStorage.removeItem(SESSION_HINT_KEY)

      showPage({ persisted: true })

      await waitFor(() => expect(result.current.user).toBeNull())
      expect(result.current.loading).toBe(false)
      expect(mockAccessToken).toBeNull()
      expect(queryClient.getQueryData(queryKeys.spaces.all)).toBeUndefined()
    })

    it('belongs to whoever is signed in now', async () => {
      const result = await signedInAsFirstUser()
      mockedRefreshAccessToken.mockImplementation(async () => {
        mockAccessToken = 'second-token'
        return 'second-token'
      })
      mockedRequest.mockResolvedValueOnce(secondUser)

      showPage({ persisted: true })

      expect(result.current.loading).toBe(true)
      await waitFor(() => expect(result.current.user).toEqual(secondUser))
      expect(result.current.loading).toBe(false)
      expect(queryClient.getQueryData(queryKeys.spaces.all)).toBeUndefined()
    })

    it('is left alone on an ordinary load', async () => {
      const result = await signedInAsFirstUser()

      showPage({ persisted: false })

      expect(result.current.user).toEqual(firstUser)
      expect(mockedRefreshAccessToken).not.toHaveBeenCalled()
    })
  })

  describe('arriving', () => {
    const user = { ...BASE_USER_FIELDS, id: 1, email: 'test@example.com', name: 'Test' }

    async function renderSignedOut() {
      const { result } = renderHook(() => ({ auth: useAuth(), visit: useVisit() }), { wrapper })
      await waitFor(() => expect(result.current.auth.loading).toBe(false))
      return result
    }

    const logIn = async (result: Awaited<ReturnType<typeof renderSignedOut>>) => {
      mockedRequest.mockResolvedValueOnce({ access_token: 'token', user } satisfies AuthResponse)
      await act(async () => {
        await result.current.auth.login('test@example.com', 'pw')
      })
    }

    it('is remembered after logging in, and forgotten on logging out', async () => {
      const result = await renderSignedOut()
      expect(result.current.visit.hasJustArrived).toBe(false)
      await logIn(result)
      expect(result.current.visit).toMatchObject({ hasJustArrived: true, isHouseOpening: true })

      mockedRequest.mockResolvedValueOnce(undefined)
      await act(async () => {
        await result.current.auth.logout()
      })
      expect(result.current.visit).toMatchObject({ hasJustArrived: false, isHouseOpening: false })
    })

    it('is remembered after registering', async () => {
      const result = await renderSignedOut()
      mockedRequest.mockResolvedValueOnce({ access_token: 'token', user } satisfies AuthResponse)
      await act(async () => {
        await result.current.auth.register('Test', 'test@example.com', 'password', 'password')
      })

      expect(result.current.visit.hasJustArrived).toBe(true)
    })

    it('is not a reload, nor a page brought back from memory', async () => {
      localStorage.setItem(SESSION_HINT_KEY, 'true')
      mockedRefreshAccessToken.mockImplementation(async () => {
        mockAccessToken = 'fresh-token'
        return 'fresh-token'
      })
      mockedRequest.mockResolvedValue(user)
      const result = await renderSignedOut()
      await waitFor(() => expect(result.current.auth.user).toEqual(user))
      expect(result.current.visit.hasJustArrived).toBe(false)

      await logIn(result)
      act(() => {
        window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }))
      })
      await waitFor(() => expect(result.current.auth.loading).toBe(false))
      expect(result.current.auth.user).toEqual(user)
      expect(result.current.visit.hasJustArrived).toBe(false)
    })
  })

  describe('session expiry', () => {
    beforeEach(() => {
      notifyManager.setScheduler((callback) => setTimeout(callback, 25))
    })

    afterEach(() => {
      notifyManager.setScheduler(defaultScheduler)
    })

    async function signIn(result: { current: ReturnType<typeof useAuth> }) {
      mockedRequest.mockResolvedValueOnce({
        access_token: 'token',
        user: { ...BASE_USER_FIELDS, id: 1, email: 'test@example.com', name: 'Test' },
      } satisfies AuthResponse)
      await act(async () => {
        await result.current.login('test@example.com', 'pw')
      })
      await waitFor(() => expect(result.current.user).not.toBeNull())
    }

    it('signs out and says so once, however many requests hit the expired session', async () => {
      queryClient.setQueryData(queryKeys.spaces.all, [{ id: 1, name: 'Kitchen' }])
      const { result } = renderHook(() => useAuth(), { wrapper })
      await waitFor(() => expect(result.current.loading).toBe(false))
      await signIn(result)

      act(() => {
        sessionExpiredHandler?.()
        sessionExpiredHandler?.()
        sessionExpiredHandler?.()
      })

      await waitFor(() => expect(result.current.user).toBeNull())
      expect(queryClient.getQueryData(queryKeys.spaces.all)).toBeUndefined()
      expect(localStorage.getItem(SESSION_HINT_KEY)).toBeNull()
      expect(await screen.findAllByText(new UnauthorizedError().message)).toHaveLength(1)
    })

    it('stays quiet when the expiry lands during a logout', async () => {
      const { result } = renderHook(() => useAuth(), { wrapper })
      await waitFor(() => expect(result.current.loading).toBe(false))
      await signIn(result)

      mockedRequest.mockImplementationOnce(async () => {
        sessionExpiredHandler?.()
        return undefined
      })
      await act(async () => {
        await result.current.logout()
      })

      await waitFor(() => expect(result.current.user).toBeNull())
      expect(screen.queryByText(new UnauthorizedError().message)).toBeNull()
    })

    it('warns again after the user signs back in and that session expires too', async () => {
      const { result } = renderHook(() => useAuth(), { wrapper })
      await waitFor(() => expect(result.current.loading).toBe(false))
      await signIn(result)
      act(() => sessionExpiredHandler?.())
      await waitFor(() => expect(result.current.user).toBeNull())

      await signIn(result)
      act(() => sessionExpiredHandler?.())

      await waitFor(() => expect(result.current.user).toBeNull())
      expect(await screen.findAllByText(new UnauthorizedError().message)).toHaveLength(2)
    })
  })
})
