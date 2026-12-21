import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { request } from '../../../src/api/client'
import LocationCard from '../../../src/components/me/LocationCard'
import { ToastProvider } from '../../../src/context/ToastContext'
import type { User } from '../../../src/types/user'

vi.mock('../../../src/api/client', () => ({ request: vi.fn(), getAccessToken: () => 'token' }))

function userFixture(overrides: Partial<User> = {}): User {
  return {
    id: 1,
    email: 'rob@rootine.app',
    name: 'Rob',
    timezone: 'UTC',
    onboarded: true,
    onboarding_intent: null,
    onboarding_step_reached: 7,
    avatar_url: null,
    latitude: null,
    longitude: null,
    location_label: 'Greenwich (default)',
    location_is_default: true,
    notify_care_reminders: true,
    notify_achievements: true,
    joined_on: '2026-01-01',
    home_view: 'house',
    pinned_entry_kinds: [],
    ...overrides,
  }
}

const SAVED = userFixture({
  latitude: 53.48,
  longitude: -2.24,
  location_label: 'Your location',
  location_is_default: false,
})

function renderCard(profile: User) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <LocationCard profile={profile} />
      </ToastProvider>
    </QueryClientProvider>,
  )
}

function patchedBody() {
  const [, , options] = vi.mocked(request).mock.calls[0]
  return JSON.parse(String(options?.body))
}

function setSecureContext(value: boolean) {
  Object.defineProperty(window, 'isSecureContext', { configurable: true, value })
}

describe('LocationCard', () => {
  let getCurrentPosition: ReturnType<typeof vi.fn>

  beforeEach(() => {
    vi.mocked(request).mockReset()
    getCurrentPosition = vi.fn()
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition } })
  })

  afterEach(() => {
    delete (navigator as { geolocation?: Geolocation }).geolocation
  })

  it('shows the label the server resolved', () => {
    renderCard(SAVED)
    expect(screen.getByText('Your location')).toBeInTheDocument()
  })

  it('offers no Clear at the default location', () => {
    renderCard(userFixture())
    expect(screen.getByText('Greenwich (default)')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /clear location/i })).not.toBeInTheDocument()
  })

  it('clears by sending null coordinates and no label', async () => {
    vi.mocked(request).mockResolvedValue(userFixture())
    renderCard(SAVED)

    fireEvent.click(screen.getByRole('button', { name: /clear location/i }))

    await waitFor(() => expect(request).toHaveBeenCalledOnce())
    expect(patchedBody()).toEqual({ user: { latitude: null, longitude: null, location_label: null } })
    expect(await screen.findByText('Location cleared')).toBeInTheDocument()
  })

  it('saves the browser position and leaves naming it to the server', async () => {
    setSecureContext(true)
    vi.mocked(request).mockResolvedValue(SAVED)
    getCurrentPosition.mockImplementation((onPosition: PositionCallback) =>
      onPosition({ coords: { latitude: 53.48, longitude: -2.24 } } as GeolocationPosition),
    )
    renderCard(userFixture())

    fireEvent.click(screen.getByRole('button', { name: /use my location/i }))

    await waitFor(() => expect(request).toHaveBeenCalledOnce())
    expect(patchedBody()).toEqual({ user: { latitude: 53.48, longitude: -2.24, location_label: null } })
    expect(await screen.findByText('Location updated')).toBeInTheDocument()
  })

  it('on an insecure origin, explains HTTPS is needed and never asks the browser', async () => {
    setSecureContext(false)
    renderCard(userFixture())

    fireEvent.click(screen.getByRole('button', { name: /use my location/i }))

    expect(await screen.findByText('Location needs a secure (HTTPS) connection')).toBeInTheDocument()
    expect(getCurrentPosition).not.toHaveBeenCalled()
  })
})
