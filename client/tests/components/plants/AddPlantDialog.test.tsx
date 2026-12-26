import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AddPlantDialog from '../../../src/components/plants/AddPlantDialog'
import { AddPlantProvider } from '../../../src/context/AddPlantContext'
import { ToastProvider } from '../../../src/context/ToastContext'
import { useAddPlant } from '../../../src/hooks/useAddPlant'
import type { Space } from '../../../src/types/space'
import type { Species } from '../../../src/types/species'

// speciesSchema requires the full Species#as_json field set.
function speciesFixture(overrides: Partial<Species> = {}): Species {
  // temperature_min/max: BigDecimal columns render as strings ("15.0"), not
  // numbers (see Species#as_json). Real values, not null, so this exercises
  // the z.string() branch rather than skipping it.
  return {
    id: 1,
    common_name: 'Species',
    scientific_name: null,
    watering_frequency_days: 7,
    feeding_frequency_days: null,
    light_requirement: null,
    humidity_preference: null,
    temperature_min: '15.0',
    temperature_max: '25.0',
    toxicity: null,
    pet_safe: null,
    difficulty: null,
    growth_rate: null,
    personality: 'chill',
    shape: 'leafy',
    popular: true,
    description: null,
    care_tips: null,
    image_url: null,
    suggested_light_level: 'medium',
    suggested_temperature_level: 'average',
    suggested_humidity_level: 'average',
    plant_levels: {
      light: ['low', 'medium', 'bright'],
      temperature: ['cool', 'average', 'warm'],
      humidity: ['dry', 'average', 'humid'],
    },
    ...overrides,
  }
}

const SPECIES = [
  speciesFixture({
    id: 1,
    common_name: 'Snake Plant',
    scientific_name: 'Dracaena trifasciata',
    feeding_frequency_days: 60,
  }),
  speciesFixture({ id: 2, common_name: 'Monstera', scientific_name: 'Monstera deliciosa', feeding_frequency_days: 30 }),
  speciesFixture({ id: 3, common_name: 'Air Plant', scientific_name: 'Tillandsia', feeding_frequency_days: null }),
]

const PERENUAL_RESULT = {
  id: null,
  perenual_id: 1468,
  common_name: 'Orchid',
  scientific_name: null,
  image_url: null,
  source: 'perenual',
}

// spaceSchema requires the full Space#as_json field set.
function spaceFixture(overrides: Partial<Space> = {}): Space {
  return {
    id: 10,
    name: 'Space',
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

const SPACES = [
  spaceFixture({ id: 10, name: 'Living Room', icon: 'couch' }),
  spaceFixture({ id: 11, name: 'Bedroom', icon: 'bed' }),
]

type PostedPlantBody = { plant: Record<string, unknown> }

let postedBody: PostedPlantBody | null = null
let lookedUpUrl: string | null = null
let createPlantErrors: Record<string, string[]> | null = null

function createdPlant(plant: Record<string, unknown>) {
  return {
    id: 99,
    nickname: plant.nickname,
    notes: null,
    space_id: 10,
    space: SPACES[0],
    species: SPECIES[0],
    calculated_watering_days: 7,
    calculated_feeding_days: 60,
    water_status: 'healthy',
    feed_status: 'healthy',
    health_state: 'thriving',
    care_due: [],
    left_to_rain: false,
    days_until_water: 7,
    days_until_feed: 60,
    last_watered_at: plant.last_watered_at,
    last_fed_at: plant.last_fed_at,
    acquired_at: plant.acquired_at ?? null,
    created_at: '2026-01-01T00:00:00Z',
  }
}

function mockFetch(url: string, init?: RequestInit) {
  if (url.endsWith('/api/v1/plants') && init?.method === 'POST') {
    postedBody = JSON.parse(init.body as string) as PostedPlantBody
    if (createPlantErrors) return Response.json({ errors: createPlantErrors }, { status: 422 })
    return Response.json(createdPlant(postedBody.plant), { status: 201 })
  }
  if (url.includes('/api/v1/species/lookup')) {
    lookedUpUrl = url
    return Response.json(speciesFixture({ id: 77, common_name: 'Orchid' }))
  }
  if (url.includes('/api/v1/species?q=')) {
    return Response.json([PERENUAL_RESULT])
  }
  if (url.includes('/api/v1/species')) {
    return Response.json(SPECIES)
  }
  if (url.includes('/api/v1/spaces')) {
    return Response.json(SPACES)
  }
  return Response.json([])
}

function Harness({ defaultSpaceId = null }: { defaultSpaceId?: number | null }) {
  const { open } = useAddPlant()
  return (
    <>
      <AddPlantDialog />
      <button type="button" onClick={() => open({ defaultSpaceId })}>
        open dialog
      </button>
    </>
  )
}

function renderWithProviders(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  return render(
    <MemoryRouter>
      <QueryClientProvider client={client}>
        <AddPlantProvider>
          <ToastProvider>{ui}</ToastProvider>
        </AddPlantProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  )
}

describe('AddPlantDialog', () => {
  beforeEach(() => {
    postedBody = null
    lookedUpUrl = null
    createPlantErrors = null
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url, init) => mockFetch(String(url), init)),
    )
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('is hidden until opened via the AddPlantProvider context', () => {
    renderWithProviders(<Harness />)
    expect(screen.queryByRole('dialog', { name: 'Add a plant' })).toBeNull()
  })

  it('shows the species picker step when first opened', async () => {
    renderWithProviders(<Harness />)
    fireEvent.click(screen.getByRole('button', { name: 'open dialog' }))
    expect(await screen.findByRole('dialog', { name: 'Add a plant' })).toBeInTheDocument()
    // StepSpecies — search input visible
    expect(screen.getByPlaceholderText('Search species…')).toBeInTheDocument()
  })

  it('advances to the details step after picking a species', async () => {
    renderWithProviders(<Harness />)
    fireEvent.click(screen.getByRole('button', { name: 'open dialog' }))
    const tile = await screen.findByRole('button', { name: /Snake Plant/ })
    fireEvent.click(tile)
    // StepDetails — nickname input + Add plant submit button
    expect(await screen.findByLabelText('Nickname')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Add plant$/ })).toBeInTheDocument()
  })

  it('Back from details returns to species picker', async () => {
    renderWithProviders(<Harness />)
    fireEvent.click(screen.getByRole('button', { name: 'open dialog' }))
    fireEvent.click(await screen.findByRole('button', { name: /Snake Plant/ }))
    await screen.findByLabelText('Nickname')
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(await screen.findByPlaceholderText('Search species…')).toBeInTheDocument()
    expect(screen.queryByLabelText('Nickname')).toBeNull()
  })

  it('hides the space picker when opened with a defaultSpaceId', async () => {
    renderWithProviders(<Harness defaultSpaceId={10} />)
    fireEvent.click(screen.getByRole('button', { name: 'open dialog' }))
    fireEvent.click(await screen.findByRole('button', { name: /Snake Plant/ }))
    await screen.findByLabelText('Nickname')
    // Space <select> should NOT render when locked.
    expect(screen.queryByLabelText('Space')).toBeNull()
    // Adding-to context line should appear with the locked space.
    await waitFor(() => expect(screen.getByText(/Adding to/)).toBeInTheDocument())
    expect(screen.getByText(/Living Room/)).toBeInTheDocument()
  })

  it('renders both date pickers (water + feed) when species has a feeding cycle', async () => {
    renderWithProviders(<Harness />)
    fireEvent.click(screen.getByRole('button', { name: 'open dialog' }))
    fireEvent.click(await screen.findByRole('button', { name: /Snake Plant/ }))
    await screen.findByLabelText('Nickname')

    expect(screen.getByText('When did you last water?')).toBeInTheDocument()
    expect(screen.getByText('When did you last feed?')).toBeInTheDocument()
  })

  it('hides the feed picker when species has no feeding cycle', async () => {
    renderWithProviders(<Harness />)
    fireEvent.click(screen.getByRole('button', { name: 'open dialog' }))
    fireEvent.click(await screen.findByRole('button', { name: /Air Plant/ }))
    await screen.findByLabelText('Nickname')

    expect(screen.getByText('When did you last water?')).toBeInTheDocument()
    expect(screen.queryByText('When did you last feed?')).toBeNull()
  })

  it("defaults the date pickers to today's date", async () => {
    renderWithProviders(<Harness />)
    fireEvent.click(screen.getByRole('button', { name: 'open dialog' }))
    fireEvent.click(await screen.findByRole('button', { name: /Snake Plant/ }))
    await screen.findByLabelText('Nickname')

    const today = new Date()
    const expected = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`

    const wateredInput = document.querySelectorAll<HTMLInputElement>('input[type="date"]')[0]
    const fedInput = document.querySelectorAll<HTMLInputElement>('input[type="date"]')[1]
    expect(wateredInput.value).toBe(expected)
    expect(fedInput.value).toBe(expected)
  })

  describe('when did you get it', () => {
    async function openDetails() {
      renderWithProviders(<Harness />)
      fireEvent.click(screen.getByRole('button', { name: 'open dialog' }))
      fireEvent.click(await screen.findByRole('button', { name: /Snake Plant/ }))
      await screen.findByLabelText('Nickname')
      fireEvent.change(await screen.findByLabelText('Space'), { target: { value: '10' } })
      return screen.getByLabelText('When did you get it?') as HTMLInputElement
    }

    async function submit() {
      fireEvent.click(screen.getByRole('button', { name: /^Add plant$/ }))
      await waitFor(() => expect(postedBody).not.toBeNull())
      if (!postedBody) throw new Error('expected the POST body to have been captured')
      return postedBody.plant
    }

    it('is optional and starts blank', async () => {
      const acquiredInput = await openDetails()

      expect(acquiredInput.value).toBe('')
      expect(acquiredInput).not.toBeRequired()
    })

    it('sends the picked date as acquired_at', async () => {
      const acquiredInput = await openDetails()
      fireEvent.change(acquiredInput, { target: { value: '2024-03-15' } })

      expect(await submit()).toMatchObject({ acquired_at: '2024-03-15' })
    })

    it('sends acquired_at as null when left blank', async () => {
      await openDetails()

      expect(await submit()).toMatchObject({ acquired_at: null })
    })

    it("shows the server's acquired_at error on the date field", async () => {
      createPlantErrors = { acquired_at: ["can't be in the future"] }
      const acquiredInput = await openDetails()
      fireEvent.change(acquiredInput, { target: { value: '2024-03-15' } })
      await submit()

      expect(await screen.findByText("can't be in the future")).toBeInTheDocument()
      expect(acquiredInput).toHaveAttribute('aria-invalid', 'true')
    })
  })

  it('saves a Perenual result by its id before adding the plant', async () => {
    renderWithProviders(<Harness />)
    fireEvent.click(screen.getByRole('button', { name: 'open dialog' }))
    fireEvent.change(await screen.findByRole('searchbox'), { target: { value: 'orchid' } })
    fireEvent.click(await screen.findByRole('button', { name: /Orchid/ }))
    fireEvent.change(await screen.findByLabelText('Space'), { target: { value: '10' } })
    fireEvent.click(screen.getByRole('button', { name: /^Add plant$/ }))

    await waitFor(() => expect(postedBody?.plant).toMatchObject({ species_id: 77 }))
    expect(lookedUpUrl).toMatch(/\/species\/lookup\?perenual_id=1468$/)
  })

  it("shows the server's last_watered_at error on the watered field", async () => {
    createPlantErrors = { last_watered_at: ["can't be more than 12 months ago"] }
    renderWithProviders(<Harness />)
    fireEvent.click(screen.getByRole('button', { name: 'open dialog' }))
    fireEvent.click(await screen.findByRole('button', { name: /Snake Plant/ }))
    await screen.findByLabelText('Nickname')
    fireEvent.change(await screen.findByLabelText('Space'), { target: { value: '10' } })
    fireEvent.click(screen.getByRole('button', { name: /^Add plant$/ }))

    expect(await screen.findByText("can't be more than 12 months ago")).toBeInTheDocument()
    expect(screen.getByLabelText(/When did you last water\?/)).toHaveAttribute('aria-invalid', 'true')
  })
})
