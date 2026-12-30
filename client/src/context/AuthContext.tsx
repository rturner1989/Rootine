import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, type ReactNode, useEffect, useEffectEvent, useRef, useState } from 'react'
import { z } from 'zod'
import { disconnectCable } from '../api/cable'
import { refreshAccessToken, request, setAccessToken, setSessionExpiredHandler } from '../api/client'
import { writeProfile } from '../api/profileCache'
import { queryKeys } from '../api/queryKeys'
import { ResponseShapeError } from '../errors/ResponseShapeError'
import { UnauthorizedError } from '../errors/UnauthorizedError'
import { useVisit } from '../hooks/useVisit'
import { type AuthResponse, authResponseSchema } from '../types/auth'
import { type User, userSchema } from '../types/user'
import { browserTimeZone } from '../utils/date/input'
import { useToast } from './ToastContext'

type ProfileUpdate = Partial<
  Pick<
    User,
    | 'name'
    | 'email'
    | 'timezone'
    | 'onboarding_intent'
    | 'onboarding_step_reached'
    | 'latitude'
    | 'longitude'
    | 'location_label'
    | 'notify_care_reminders'
    | 'notify_achievements'
  >
>

type AuthContextValue = {
  user: User | null
  loading: boolean
  login: (email: string, password: string) => Promise<User>
  register: (name: string, email: string, password: string, passwordConfirmation: string) => Promise<User>
  logout: () => Promise<boolean>
  markOnboarded: () => Promise<void>
  updateUser: (data: ProfileUpdate) => Promise<User>
}

export const AuthContext = createContext<AuthContextValue | null>(null)

// The signed-in user lives in exactly one place: the profile query
// cache. The Me page fetches into it; the top bar and
// onboarding read it through useAuth().user; and the auth flows below
// seed it. Holding a second copy here would mean two that drift — the
// bug this replaced.

// Non-sensitive flag that gates whether we probe /api/v1/token on mount.
// The real refresh token lives in the httpOnly cookie; this hint only
// suppresses the 401-noise on anonymous page loads.
const SESSION_HINT_KEY = 'plantcare:session-hint'

function hasSessionHint(): boolean {
  try {
    return localStorage.getItem(SESSION_HINT_KEY) === 'true'
  } catch {
    return false
  }
}

function setSessionHint(value: boolean): void {
  try {
    if (value) {
      localStorage.setItem(SESSION_HINT_KEY, 'true')
    } else {
      localStorage.removeItem(SESSION_HINT_KEY)
    }
  } catch {
    // localStorage may be unavailable (incognito, SSR, disabled cookies).
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true)
  const queryClient = useQueryClient()
  const toast = useToast()
  const { arrive, forget } = useVisit()
  // Set from the moment a logout or an expiry starts until the next sign-in,
  // so the two can't both tear the session down, and the burst of failing
  // queries an expiry produces signs out once.
  const sessionEndingRef = useRef(false)

  // enabled: false — this observer never fetches, it only subscribes to
  // the cache so useAuth().user re-renders whenever the profile changes,
  // whether that's a seed here or a refetch from the Me page's own query.
  // The queryFn is carried only to match useProfile's, so React Query
  // doesn't warn about a keyed query with no fetcher; it never runs here.
  const { data: user } = useQuery({
    queryKey: queryKeys.profile,
    queryFn: () => request('/api/v1/profile', userSchema),
    enabled: false,
  })

  const seedProfile = (profile: User | null) => writeProfile(queryClient, profile)

  // The server's "today" is the profile's timezone, so it follows the browser
  // the user is signed in on. Awaited so the first plants to load are already in
  // the right zone. A failed save keeps the stored zone until the next
  // sign-in rather than failing the sign-in itself.
  const syncTimeZone = async (profile: User) => {
    const timeZone = browserTimeZone()
    if (!timeZone || profile.timezone === timeZone) return

    try {
      seedProfile(
        await request('/api/v1/profile', userSchema, {
          method: 'PATCH',
          body: JSON.stringify({ user: { timezone: timeZone } }),
        }),
      )
    } catch {
      // The stored zone stands; see above.
    }
  }

  const clearAccountData = () => {
    setAccessToken(null)
    // Null the profile before clearing, not after: clear() detaches
    // this observer, so a write that follows it never reaches the one
    // reading user. This order leaves user null and the rest of the
    // cache wiped so nothing leaks to the next sign-in.
    seedProfile(null)
    queryClient.clear()
    // An error toast has no time limit, and its Retry would act for whoever
    // signs in next.
    toast.dismissAll()
    disconnectCable()
    forget()
  }

  // Any failure (no refresh cookie, network, a drifted response) leaves the
  // user signed out locally. The httpOnly refresh cookie is untouched, and
  // the hint only goes when the server rejects the session (401): a reload
  // aborts this restore mid-request, and without the hint the next load
  // would skip the restore and land on /login with a valid cookie.
  const restoreSessionOnLoad = async () => {
    try {
      await refreshAccessToken()
      const profile = await request('/api/v1/profile', userSchema)
      sessionEndingRef.current = false
      seedProfile(profile)
      await syncTimeZone(profile)
    } catch (error) {
      if (error instanceof ResponseShapeError || error instanceof z.ZodError) {
        console.error('Auth bootstrap: a session-restore response failed its schema', error)
      }
      seedProfile(null)
      setAccessToken(null)
      if (error instanceof UnauthorizedError) setSessionHint(false)
    }
  }

  const startSession = useEffectEvent(() => {
    if (!hasSessionHint()) {
      setLoading(false)
      return
    }
    restoreSessionOnLoad().finally(() => setLoading(false))
  })

  useEffect(() => {
    startSession()
  }, [])

  // Back can bring a whole page back from memory, still signed in as it was
  // when it was left. Someone may have logged out or changed account since, so
  // it starts over as a fresh load would.
  const restartSession = useEffectEvent((event: PageTransitionEvent) => {
    if (!event.persisted) return

    clearAccountData()
    setLoading(true)
    startSession()
  })

  useEffect(() => {
    const handlePageShow = (event: PageTransitionEvent) => restartSession(event)
    window.addEventListener('pageshow', handlePageShow)
    return () => window.removeEventListener('pageshow', handlePageShow)
  }, [])

  const openSession = async ({ access_token, user: signedInUser }: AuthResponse) => {
    sessionEndingRef.current = false
    setAccessToken(access_token)
    seedProfile(signedInUser)
    setSessionHint(true)
    arrive()
    await syncTimeZone(signedInUser)
    return signedInUser
  }

  const login = async (email: string, password: string) => {
    const data = await request('/api/v1/session', authResponseSchema, {
      method: 'POST',
      body: JSON.stringify({ session: { email, password } }),
    })
    return openSession(data)
  }

  const register = async (name: string, email: string, password: string, passwordConfirmation: string) => {
    const data = await request('/api/v1/registration', authResponseSchema, {
      method: 'POST',
      body: JSON.stringify({
        user: { name, email, password, password_confirmation: passwordConfirmation },
      }),
    })
    return openSession(data)
  }

  const markOnboarded = async () => {
    seedProfile(
      await request('/api/v1/onboarding/completion', userSchema, {
        method: 'POST',
        body: JSON.stringify({}),
      }),
    )
  }

  // Used by the onboarding wizard, which writes intent/step without the
  // Me page's mutation hooks. Patches the same cache everyone reads.
  const updateUser = async (data: ProfileUpdate) => {
    const updatedUser = await request('/api/v1/profile', userSchema, {
      method: 'PATCH',
      body: JSON.stringify({ user: data }),
    })
    seedProfile(updatedUser)
    return updatedUser
  }

  const clearSession = () => {
    clearAccountData()
    setSessionHint(false)
  }

  const closeServerSession = async () => {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        await request('/api/v1/session', z.void(), { method: 'DELETE' })
        return true
      } catch (error) {
        if (error instanceof UnauthorizedError) return true
      }
    }
    return false
  }

  // Resolves false when the server never confirmed the session closed, so the
  // caller can say the refresh cookie may still be live.
  const logout = async () => {
    sessionEndingRef.current = true
    const serverSessionClosed = await closeServerSession()
    clearSession()
    return serverSessionClosed
  }

  // ProtectedRoute sends the now-signed-out user to /login.
  const expireSession = useEffectEvent(() => {
    if (sessionEndingRef.current) return

    sessionEndingRef.current = true
    clearSession()
    toast.warn(new UnauthorizedError().message)
  })

  useEffect(() => {
    setSessionExpiredHandler(() => expireSession())
    return () => setSessionExpiredHandler(null)
  }, [])

  const value = { user: user ?? null, loading, login, register, logout, markOnboarded, updateUser }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
