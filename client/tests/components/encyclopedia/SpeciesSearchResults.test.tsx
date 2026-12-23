import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { request } from '../../../src/api/client'
import SpeciesSearchResults from '../../../src/components/encyclopedia/SpeciesSearchResults'
import type { SpeciesSearchResult } from '../../../src/types/species'

vi.mock('../../../src/api/client', () => ({ request: vi.fn() }))

const mockedRequest = vi.mocked(request)

function renderResults(query: string, settledQuery = query) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <SpeciesSearchResults query={query} settledQuery={settledQuery} />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('SpeciesSearchResults', () => {
  afterEach(() => mockedRequest.mockReset())

  it('shows species-card placeholders in a busy region while the search runs', () => {
    mockedRequest.mockReturnValue(new Promise(() => {}))

    renderResults('monstera')
    const status = screen.getByRole('status')
    expect(status).toHaveTextContent('Searching species…')
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull()
  })

  it('waits for typing to pause before searching', () => {
    renderResults('fe', '')

    expect(screen.getByRole('status')).toHaveTextContent('Searching species…')
    expect(mockedRequest).not.toHaveBeenCalled()
  })

  it('swaps the placeholders for the results once they arrive', async () => {
    mockedRequest.mockResolvedValue([
      {
        id: null,
        source: 'perenual',
        perenual_id: 7,
        common_name: 'Swiss Cheese Plant',
        scientific_name: 'Monstera deliciosa',
        image_url: null,
      },
    ] satisfies SpeciesSearchResult[])

    renderResults('monstera')
    expect(await screen.findByText('Swiss Cheese Plant')).toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })
})
