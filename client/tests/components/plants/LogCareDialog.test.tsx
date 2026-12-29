import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import LogCareDialog from '../../../src/components/plants/LogCareDialog'
import { ToastProvider } from '../../../src/context/ToastContext'
import type { Plant } from '../../../src/types/plant'
import type { Space } from '../../../src/types/space'
import type { Species } from '../../../src/types/species'

const auth = vi.hoisted(() => ({ timezone: 'UTC' }))

vi.mock('../../../src/hooks/useAuth', () => ({
  useAuth: () => ({ user: { timezone: auth.timezone } }),
}))

function spaceFixture(overrides: Partial<Space> = {}): Space {
  return {
    id: 1,
    name: 'Living Room',
    icon: 'couch',
    category: 'indoor',
    light_level: 'medium',
    temperature_level: 'average',
    humidity_level: 'average',
    open_to_rain: true,
    archived_at: null,
    plants_count: 0,
    created_at: '2026-01-01T00:00:00Z',
    ...overrides,
  }
}

function speciesFixture(overrides: Partial<Species> = {}): Species {
  return {
    id: 1,
    common_name: 'Monstera',
    scientific_name: null,
    watering_frequency_days: 7,
    feeding_frequency_days: null,
    light_requirement: null,
    humidity_preference: null,
    temperature_min: null,
    temperature_max: null,
    toxicity: null,
    pet_safe: null,
    difficulty: null,
    growth_rate: null,
    personality: 'dramatic',
    shape: 'leafy',
    popular: false,
    description: null,
    care_tips: null,
    image_url: null,
    suggested_light_level: 'medium',
    suggested_temperature_level: 'average',
    suggested_humidity_level: 'average',
    plant_levels: { light: [], temperature: [], humidity: [] },
    ...overrides,
  }
}

function plantFixture(overrides: Partial<Plant> = {}): Plant {
  return {
    id: 7,
    nickname: 'Monty',
    notes: null,
    space_id: 1,
    space: spaceFixture(),
    species: speciesFixture(),
    calculated_watering_days: 7,
    calculated_feeding_days: null,
    water_status: 'healthy',
    feed_status: 'healthy',
    health_state: 'thriving',
    care_due: [],
    left_to_rain: false,
    days_until_water: 5,
    days_until_feed: 14,
    last_watered_at: null,
    last_fed_at: null,
    acquired_at: null,
    created_at: '2026-01-01T00:00:00Z',
    photo: null,
    ...overrides,
  }
}

const PLANT = plantFixture()

type PostedCareLogBody = { care_log: Record<string, unknown> }

let postedBody: PostedCareLogBody | null = null
let rejectPerformedAt: string | null = null

function mockFetch(url: string, init?: RequestInit) {
  if (url.includes(`/api/v1/plants/${PLANT.id}/care_logs`) && init?.method === 'POST') {
    postedBody = JSON.parse(init.body as string) as PostedCareLogBody
    if (rejectPerformedAt) {
      return Response.json({ errors: { performed_at: [rejectPerformedAt] } }, { status: 422 })
    }
    // careLogSchema requires created_at and narration too: the client never
    // sends either, so the fixture adds them back onto the echo.
    return Response.json({
      id: 1,
      performed_at: '2026-05-01T09:00:00Z',
      created_at: '2026-05-01T00:00:00Z',
      narration: null,
      source: 'user',
      rainfall_mm: null,
      ...postedBody.care_log,
    })
  }
  return Response.json({})
}

function renderWithProviders(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  return render(
    <MemoryRouter>
      <QueryClientProvider client={client}>
        <ToastProvider>{ui}</ToastProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  )
}

describe('LogCareDialog', () => {
  beforeEach(() => {
    postedBody = null
    rejectPerformedAt = null
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url, init) => mockFetch(String(url), init)),
    )
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
    auth.timezone = 'UTC'
  })

  it("defaults When to today in the user's timezone, not the device's", () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-05-01T12:00:00Z'))
    auth.timezone = 'Pacific/Kiritimati'

    renderWithProviders(<LogCareDialog plant={PLANT} open onClose={() => {}} />)

    const whenField = screen.getByLabelText(/When/)
    expect(whenField).toHaveValue('2026-05-02')
    expect(whenField).toHaveAttribute('max', '2026-05-02')
  })

  it('renders Water + Feed care-type options and defaults to Water', () => {
    renderWithProviders(<LogCareDialog plant={PLANT} open onClose={() => {}} />)
    const waterRadio = screen.getByRole('radio', { name: /Water/ })
    const feedRadio = screen.getByRole('radio', { name: /Feed/ })
    expect(waterRadio).toBeChecked()
    expect(feedRadio).not.toBeChecked()
  })

  it('honours the defaultCareType prop', () => {
    renderWithProviders(<LogCareDialog plant={PLANT} open onClose={() => {}} defaultCareType="feeding" />)
    expect(screen.getByRole('radio', { name: /Feed/ })).toBeChecked()
    expect(screen.getByRole('radio', { name: /Water/ })).not.toBeChecked()
  })

  it('submits care_type and notes for today with no performed_on, so the server stamps now', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-05-01T12:00:00Z'))
    const onClose = vi.fn()
    renderWithProviders(<LogCareDialog plant={PLANT} open onClose={onClose} />)

    fireEvent.click(screen.getByRole('radio', { name: /Feed/ }))
    fireEvent.change(screen.getByLabelText('Notes'), { target: { value: 'gave half-strength' } })
    fireEvent.click(screen.getByRole('button', { name: /^Log care$/ }))

    await waitFor(() => expect(postedBody).not.toBeNull())
    if (!postedBody) throw new Error('expected the POST body to have been captured')
    const body = postedBody
    expect(body.care_log.care_type).toBe('feeding')
    expect(body.care_log.notes).toBe('gave half-strength')
    expect(body.care_log).not.toHaveProperty('performed_on')
    expect(body.care_log).not.toHaveProperty('performed_at')
    await waitFor(() => expect(onClose).toHaveBeenCalled())
  })

  it('sends an earlier picked day as performed_on, leaving the time to the server', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-05-01T12:00:00Z'))
    renderWithProviders(<LogCareDialog plant={PLANT} open onClose={() => {}} />)

    fireEvent.change(screen.getByLabelText(/When/), { target: { value: '2026-04-20' } })
    fireEvent.click(screen.getByRole('button', { name: /^Log care$/ }))

    await waitFor(() => expect(postedBody).not.toBeNull())
    expect(postedBody?.care_log.performed_on).toBe('2026-04-20')
    expect(postedBody?.care_log).not.toHaveProperty('performed_at')
  })

  it('omits notes when textarea is empty', async () => {
    renderWithProviders(<LogCareDialog plant={PLANT} open onClose={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: /^Log care$/ }))
    await waitFor(() => expect(postedBody).not.toBeNull())
    if (!postedBody) throw new Error('expected the POST body to have been captured')
    expect(postedBody.care_log.notes).toBeNull()
  })

  it('shows a rejected date inline on the When field, keeps the dialog open, and fires no toast', async () => {
    rejectPerformedAt = "can't be more than 12 months ago"
    const onClose = vi.fn()
    renderWithProviders(<LogCareDialog plant={PLANT} open onClose={onClose} />)

    fireEvent.click(screen.getByRole('button', { name: /^Log care$/ }))

    const whenField = screen.getByLabelText(/When/)
    await waitFor(() => expect(whenField).toHaveAttribute('aria-invalid', 'true'))
    expect(whenField).toHaveAccessibleDescription("can't be more than 12 months ago")
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('clears a rejected date error when the dialog is closed and reopened', async () => {
    rejectPerformedAt = "can't be more than 12 months ago"
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
    const withProviders = (ui: ReactElement) => (
      <MemoryRouter>
        <QueryClientProvider client={client}>
          <ToastProvider>{ui}</ToastProvider>
        </QueryClientProvider>
      </MemoryRouter>
    )
    const { rerender } = render(withProviders(<LogCareDialog plant={PLANT} open onClose={vi.fn()} />))
    fireEvent.click(screen.getByRole('button', { name: /^Log care$/ }))
    await waitFor(() => expect(screen.getByLabelText(/When/)).toHaveAttribute('aria-invalid', 'true'))

    rerender(withProviders(<LogCareDialog plant={PLANT} open={false} onClose={vi.fn()} />))
    rerender(withProviders(<LogCareDialog plant={PLANT} open onClose={vi.fn()} />))

    await waitFor(() => expect(screen.getByLabelText(/When/)).not.toHaveAttribute('aria-invalid', 'true'))
  })
})
