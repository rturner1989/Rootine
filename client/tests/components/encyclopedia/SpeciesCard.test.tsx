import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { request } from '../../../src/api/client'
import SpeciesCard from '../../../src/components/encyclopedia/SpeciesCard'
import type { Species, SpeciesIndexResult, SpeciesSearchResult } from '../../../src/types/species'

function speciesFixture(overrides: Partial<Species> = {}): Species {
  return {
    id: 7,
    common_name: 'Monstera Deliciosa',
    scientific_name: 'Monstera deliciosa',
    watering_frequency_days: 7,
    feeding_frequency_days: null,
    light_requirement: null,
    humidity_preference: null,
    temperature_min: null,
    temperature_max: null,
    toxicity: null,
    pet_safe: false,
    difficulty: 'beginner',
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

function speciesSearchResultFixture(overrides: Partial<SpeciesSearchResult> = {}): SpeciesSearchResult {
  return {
    id: null,
    perenual_id: 1468,
    common_name: 'orchid',
    scientific_name: "Calanthe 'Kozu Spice'",
    image_url: null,
    source: 'perenual',
    ...overrides,
  }
}

vi.mock('../../../src/api/client', () => ({ request: vi.fn() }))

function renderCard(species: SpeciesIndexResult) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <SpeciesCard species={species} />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

function renderWithRoutes(species: SpeciesIndexResult) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/encyclopedia']}>
        <Routes>
          <Route path="/encyclopedia" element={<SpeciesCard species={species} />} />
          <Route path="/encyclopedia/species/:id" element={<p>Species page</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('SpeciesCard', () => {
  const base = speciesFixture()

  it('renders common and scientific name', () => {
    renderCard(base)
    expect(screen.getByText('Monstera Deliciosa')).toBeInTheDocument()
    expect(screen.getByText('Monstera deliciosa')).toBeInTheDocument()
  })

  it('links to the species detail route', () => {
    renderCard(base)
    expect(screen.getByRole('link')).toHaveAttribute('href', '/encyclopedia/species/7')
  })

  it('links a Perenual-only result (no local id) through its perenual_id', () => {
    renderCard(speciesSearchResultFixture())
    const href = screen.getByRole('link').getAttribute('href')
    if (!href) throw new Error('expected the species link to have an href')
    expect(href).toContain('/encyclopedia/species/lookup?')
    expect(href).toContain('perenual_id=1468')
    expect(decodeURIComponent(href)).toContain('common_name=orchid')
  })

  it('shows the pet-safety trait from the server tri-state', () => {
    renderCard({ ...base, pet_safe: true })
    expect(screen.getByText('Pet-safe')).toBeInTheDocument()
  })

  it('does not claim safety when pet_safe is unknown', () => {
    renderCard({ ...base, pet_safe: null })
    expect(screen.queryByText('Pet-safe')).not.toBeInTheDocument()
    expect(screen.getByText('Pet safety unknown')).toBeInTheDocument()
  })

  it('keeps a visible focus ring on the card link', () => {
    renderCard(base)
    // Regression guard: the link strips the default outline, so it must
    // supply a focus-visible ring replacement (WCAG 2.4.7).
    expect(screen.getByRole('link').className).toMatch(/focus-visible:ring/)
  })

  it('renders the species image when image_url is present', () => {
    const { container } = renderCard({ ...base, image_url: 'https://example.com/monstera.jpg' })
    const image = container.querySelector('img')
    expect(image).not.toBeNull()
    expect(image).toHaveAttribute('src', 'https://example.com/monstera.jpg')
  })

  it('falls back to the emoji tile when there is no image', () => {
    const { container } = renderCard({ ...base, image_url: null })
    expect(container.querySelector('img')).toBeNull()
    expect(screen.getByText('🌿')).toBeInTheDocument()
  })

  // Opening a species cold showed a blank page while its record loaded. A
  // press is commitment, so fetching on it costs no Perenual quota that the
  // click wouldn't spend anyway; hovering never fetches.
  describe('loading the species on press', () => {
    afterEach(() => vi.mocked(request).mockReset())

    it('starts fetching a catalogue species when the card is pressed', () => {
      vi.mocked(request).mockReturnValue(new Promise(() => {}))
      renderCard(base)

      fireEvent.pointerDown(screen.getByRole('link'))

      expect(request).toHaveBeenCalledWith(`/api/v1/species/${base.id}`, expect.anything())
    })

    it('does not fetch on hover', () => {
      renderCard(base)

      fireEvent.pointerEnter(screen.getByRole('link'), { pointerType: 'mouse' })

      expect(request).not.toHaveBeenCalled()
    })
  })

  // The grid stays on screen until the species is ready (or 400ms pass), so
  // arriving never shows a blank page or a skeleton that vanishes at once.
  describe('opening a species', () => {
    afterEach(() => {
      vi.mocked(request).mockReset()
      vi.useRealTimers()
    })

    it('stays on the grid until the species has loaded, then opens it', async () => {
      let resolveSpecies: (value: unknown) => void = () => {}
      vi.mocked(request).mockReturnValue(new Promise((resolve) => (resolveSpecies = resolve)))
      renderWithRoutes(base)

      fireEvent.click(screen.getByRole('link'))

      expect(screen.queryByText('Species page')).not.toBeInTheDocument()
      await act(async () => resolveSpecies(base))
      expect(await screen.findByText('Species page')).toBeInTheDocument()
    })

    it('opens anyway after 400ms when the species is slow', async () => {
      vi.useFakeTimers()
      vi.mocked(request).mockReturnValue(new Promise(() => {}))
      renderWithRoutes(base)

      fireEvent.click(screen.getByRole('link'))
      await act(async () => vi.advanceTimersByTime(399))
      expect(screen.queryByText('Species page')).not.toBeInTheDocument()
      await act(async () => vi.advanceTimersByTime(1))

      expect(screen.getByText('Species page')).toBeInTheDocument()
    })

    it('leaves modified clicks to the browser, for opening in a new tab', () => {
      vi.mocked(request).mockReturnValue(new Promise(() => {}))
      renderWithRoutes(base)

      const notPrevented = fireEvent.click(screen.getByRole('link'), { metaKey: true })

      expect(notPrevented).toBe(true)
    })
  })
})
