import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useParams } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { request } from '../../../src/api/client'
import { queryKeys } from '../../../src/api/queryKeys'
import Row from '../../../src/components/plants/Row'
import { usePlant } from '../../../src/hooks/usePlants'
import type { Plant } from '../../../src/types/plant'
import type { Space } from '../../../src/types/space'
import type { Species } from '../../../src/types/species'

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
    common_name: 'Monstera deliciosa',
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
    id: 1,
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
    ...overrides,
  }
}

vi.mock('../../../src/api/client', () => ({ request: vi.fn() }))

const mockedRequest = vi.mocked(request)
let queryClient: QueryClient

beforeEach(() => {
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 60_000 } } })
  mockedRequest.mockReset()
})

function PlantPage() {
  const { id } = useParams()
  const { data: plant } = usePlant(id)
  return <p>{plant ? `Detail for ${plant.nickname}` : 'Loading plant'}</p>
}

function renderRow(plant: Plant) {
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <Routes>
          <Route path="/" element={<Row plant={plant} />} />
          <Route path="/plants/:id" element={<PlantPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const baseHealthy = plantFixture()

describe('Row', () => {
  it('renders nickname and species name', () => {
    renderRow(baseHealthy)
    expect(screen.getByText('Monty')).toBeInTheDocument()
    expect(screen.getByText('Monstera deliciosa')).toBeInTheDocument()
  })

  it('links the row to the plant detail route', () => {
    renderRow(baseHealthy)
    expect(screen.getByRole('link', { name: /Monty/ })).toHaveAttribute('href', '/plants/1')
  })

  it('shows "In N days" when not due', () => {
    renderRow(plantFixture({ days_until_water: 5, days_until_feed: 14 }))
    expect(screen.getByText('In 5 days')).toBeInTheDocument()
  })

  it('shows "Due today" when zero days remain', () => {
    renderRow(plantFixture({ days_until_water: 0, water_status: 'due_today' }))
    expect(screen.getByText('Due today')).toBeInTheDocument()
  })

  it('renders the overdue label as Fraunces italic em', () => {
    const overdue = plantFixture({
      water_status: 'overdue',
      days_until_water: -3,
    })
    renderRow(overdue)
    const label = screen.getByText('3 days overdue')
    expect(label.tagName.toLowerCase()).toBe('em')
  })

  it('applies the wilting mood class when the plant is overdue', () => {
    const { container } = renderRow(plantFixture({ water_status: 'overdue', days_until_water: -2 }))
    const moodDot = container.querySelector('.mood-pulse')
    expect(moodDot).toBeInTheDocument()
  })

  it('applies the thirsty mood class when due today', () => {
    const { container } = renderRow(plantFixture({ water_status: 'due_today', days_until_water: 0 }))
    const moodDot = container.querySelector('.ring-sunshine-deep')
    expect(moodDot).toBeInTheDocument()
  })

  it('applies the thriving mood class when nothing is due', () => {
    const { container } = renderRow(baseHealthy)
    const moodDot = container.querySelector('.ring-leaf-deep')
    expect(moodDot).toBeInTheDocument()
  })

  describe('prefetching the plant detail on intent', () => {
    it('loads the plant detail key, and only that, when hovered twice', async () => {
      mockedRequest.mockResolvedValue(baseHealthy)
      renderRow(baseHealthy)
      const row = screen.getByRole('link', { name: /Monty/ })

      fireEvent.pointerEnter(row, { pointerType: 'mouse' })
      fireEvent.pointerEnter(row, { pointerType: 'mouse' })

      await waitFor(() => expect(queryClient.getQueryData(queryKeys.plants.detail(1))).toEqual(baseHealthy))
      expect(mockedRequest).toHaveBeenCalledTimes(1)
      expect(mockedRequest).toHaveBeenCalledWith('/api/v1/plants/1', expect.anything())
    })

    it('opens the detail page from the prefetched entry without a second request', async () => {
      mockedRequest.mockResolvedValue(baseHealthy)
      renderRow(baseHealthy)
      const row = screen.getByRole('link', { name: /Monty/ })

      fireEvent.pointerEnter(row, { pointerType: 'mouse' })
      await waitFor(() => expect(queryClient.getQueryData(queryKeys.plants.detail(1))).toEqual(baseHealthy))
      fireEvent.click(row)

      expect(screen.getByText('Detail for Monty')).toBeInTheDocument()
      expect(mockedRequest).toHaveBeenCalledTimes(1)
    })

    it('joins the in-flight prefetch when clicked before it lands', async () => {
      mockedRequest.mockResolvedValue(baseHealthy)
      renderRow(baseHealthy)
      const row = screen.getByRole('link', { name: /Monty/ })

      fireEvent.pointerEnter(row, { pointerType: 'mouse' })
      fireEvent.click(row)

      expect(await screen.findByText('Detail for Monty')).toBeInTheDocument()
      expect(mockedRequest).toHaveBeenCalledTimes(1)
    })
  })
})
