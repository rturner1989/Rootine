import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { request } from '../../src/api/client'
import Today from '../../src/pages/Today'

vi.mock('../../src/api/client', () => ({ request: vi.fn() }))
vi.mock('../../src/hooks/useAuth', () => ({ useAuth: () => ({ user: { name: 'Rob Turner' } }) }))
vi.mock('../../src/hooks/useAddPlant', () => ({ useAddPlant: () => ({ open: vi.fn() }) }))

describe('Today loading', () => {
  it('keeps the greeting and shows the page placeholders in a busy region on first load', () => {
    vi.mocked(request).mockReturnValue(new Promise(() => {}))
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <Today />
        </MemoryRouter>
      </QueryClientProvider>,
    )

    // The header streak ring announces its own load too; the page's status is the one under test.
    const statuses = screen.getAllByRole('status').map((element) => element.textContent)
    expect(statuses).toContain('Loading your plants…')
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Rob')
  })
})
