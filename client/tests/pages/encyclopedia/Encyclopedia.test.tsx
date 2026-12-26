import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link, MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { request } from '../../../src/api/client'
import Encyclopedia from '../../../src/pages/encyclopedia/Encyclopedia'
import type { Space } from '../../../src/types/space'
import type { Species, SpeciesBrowsePayload, SpeciesGroupedPayload } from '../../../src/types/species'

// Encyclopedia only reads `request` from api/client.
vi.mock('../../../src/api/client', () => ({ request: vi.fn() }))

const mockedRequest = vi.mocked(request)

function LocationProbe() {
  const location = useLocation()
  return <span data-testid="location">{location.pathname + location.search}</span>
}

function renderPage(entry = '/encyclopedia') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const view = render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[entry]}>
        <Encyclopedia />
        <LocationProbe />
        <Link to="/encyclopedia">Find a plant</Link>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return { ...view, client }
}

function browsePayload(species: Species[]): SpeciesBrowsePayload {
  return { species, facets: { pet_safe: 0, difficulty: {}, light: {} } }
}

// speciesSchema requires the full Species#as_json field set.
function speciesFixture(overrides: Partial<Species> = {}): Species {
  return {
    id: 1,
    common_name: 'Species',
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

// spaceSchema requires the full Space#as_json field set.
function spaceFixture(overrides: Partial<Space> = {}): Space {
  return {
    id: 1,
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

describe('Encyclopedia', () => {
  afterEach(() => mockedRequest.mockReset())

  it('renders the species grid from the browse payload', async () => {
    // pet_safe: true so the species agrees with facets.pet_safe: browse_facets
    // counts poisonous_to_pets == false (pet_safe: true) catalogue-wide, so a
    // facet count of 1 implies at least one safe species exists.
    mockedRequest.mockResolvedValue({
      species: [
        speciesFixture({
          id: 1,
          common_name: 'Monstera Deliciosa',
          scientific_name: 'Monstera deliciosa',
          pet_safe: true,
          difficulty: 'beginner',
        }),
      ],
      facets: { pet_safe: 1, difficulty: { beginner: 1 }, light: { medium: 1 } },
    } satisfies SpeciesBrowsePayload)

    renderPage()
    expect(await screen.findByText('Monstera Deliciosa')).toBeInTheDocument()
  })

  it('shows species-card placeholders in a busy region while the grid first loads', () => {
    mockedRequest.mockReturnValue(new Promise(() => {}))

    renderPage()
    const status = screen.getByRole('status')
    expect(status).toHaveTextContent('Loading species…')
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull()
  })

  it('keeps the grid on screen without placeholders while it refetches', async () => {
    mockedRequest.mockResolvedValue(browsePayload([speciesFixture({ common_name: 'Monstera Deliciosa' })]))
    const { client } = renderPage()
    expect(await screen.findByText('Monstera Deliciosa')).toBeInTheDocument()

    mockedRequest.mockReturnValue(new Promise(() => {}))
    await act(() => {
      client.invalidateQueries()
    })
    await waitFor(() => expect(client.isFetching()).toBeGreaterThan(0))

    expect(screen.getByText('Monstera Deliciosa')).toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(document.querySelector('[aria-busy="true"]')).toBeNull()
  })

  it('shows placeholders while the grouped view first loads', () => {
    mockedRequest.mockReturnValue(new Promise(() => {}))

    renderPage('/encyclopedia?view=spaces')
    expect(screen.getByRole('status')).toHaveTextContent('Loading recommendations…')
  })

  it('shows the filtered-empty state when the grid comes back empty', async () => {
    mockedRequest.mockResolvedValue({
      species: [],
      facets: { pet_safe: 0, difficulty: {}, light: {} },
    } satisfies SpeciesBrowsePayload)

    renderPage()
    await waitFor(() => expect(screen.getByText(/no species match/i)).toBeInTheDocument())
  })

  it('renders grouped sections when view=spaces', async () => {
    mockedRequest.mockResolvedValue({
      groups: [
        {
          space: spaceFixture({ id: 1, name: 'Living Room', icon: 'couch' }),
          species: [speciesFixture({ id: 9, common_name: 'Snake Plant', pet_safe: false })],
        },
      ],
    } satisfies SpeciesGroupedPayload)

    renderPage('/encyclopedia?view=spaces')
    expect(await screen.findByRole('heading', { name: /Living Room/i })).toBeInTheDocument()
  })

  it('shows an error state when the browse grid request fails', async () => {
    mockedRequest.mockRejectedValue(new Error('boom'))

    renderPage()
    expect(await screen.findByRole('heading', { name: /couldn't load/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument()
    // A failed request must not be mistaken for "no results" — that's the
    // exact regression this branch guards against.
    expect(screen.queryByText(/no species match/i)).not.toBeInTheDocument()
  })

  it('shows an error state when the grouped view request fails', async () => {
    mockedRequest.mockRejectedValue(new Error('boom'))

    renderPage('/encyclopedia?view=spaces')
    expect(await screen.findByRole('heading', { name: /couldn't load/i })).toBeInTheDocument()
    expect(screen.queryByText(/add a space to see recommendations/i)).not.toBeInTheDocument()
  })
  describe('search', () => {
    const searchCalls = () => mockedRequest.mock.calls.filter(([path]) => String(path).startsWith('/api/v1/species?q='))

    function serveSearch() {
      mockedRequest.mockImplementation(async (path) => {
        if (String(path).startsWith('/api/v1/species?q='))
          return [speciesFixture({ id: 7, common_name: 'Boston Fern' })]
        return browsePayload([speciesFixture({ common_name: 'Monstera Deliciosa' })])
      })
    }

    it('opens a search carried in the address, field filled in', async () => {
      serveSearch()
      renderPage('/encyclopedia?q=fern')

      expect(screen.getByRole('searchbox')).toHaveValue('fern')
      expect(await screen.findByText('Boston Fern')).toBeInTheDocument()
      expect(screen.queryByText('Monstera Deliciosa')).not.toBeInTheDocument()
    })

    it('keeps every letter of fast typing, and asks the server once', async () => {
      serveSearch()
      renderPage()
      await userEvent.type(screen.getByRole('searchbox'), 'fern')

      expect(screen.getByRole('searchbox')).toHaveValue('fern')
      expect(screen.getByTestId('location')).toHaveTextContent(/^\/encyclopedia$/)
      await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('?q=fern'))
      expect(await screen.findByText('Boston Fern')).toBeInTheDocument()
      expect(searchCalls()).toHaveLength(1)
    })

    it('drops the query from the address and brings the grid back when cleared', async () => {
      serveSearch()
      renderPage('/encyclopedia?q=fern')
      await userEvent.click(screen.getByRole('button', { name: 'Clear search' }))

      expect(await screen.findByText('Monstera Deliciosa')).toBeInTheDocument()
      await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/encyclopedia$/))
    })

    it('leaves the filters in the address alone', async () => {
      serveSearch()
      renderPage('/encyclopedia?pet_safe=true')
      await userEvent.type(screen.getByRole('searchbox'), 'fern')

      await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('?pet_safe=true&q=fern'))
    })

    it('empties the field when a link leads to the page without a search', async () => {
      serveSearch()
      renderPage('/encyclopedia?q=fern')
      await userEvent.click(screen.getByRole('link', { name: 'Find a plant' }))

      expect(screen.getByRole('searchbox')).toHaveValue('')
      expect(await screen.findByText('Monstera Deliciosa')).toBeInTheDocument()
      expect(screen.getByTestId('location')).toHaveTextContent(/^\/encyclopedia$/)
    })

    it('does not ask the server about a single letter', async () => {
      serveSearch()
      renderPage()
      await userEvent.type(screen.getByRole('searchbox'), 'f')
      await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('?q=f'))

      expect(searchCalls()).toHaveLength(0)
    })
  })
})
