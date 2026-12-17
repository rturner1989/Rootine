import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { request } from '../../src/api/client'
import { ToastProvider } from '../../src/context/ToastContext'
import Plant from '../../src/pages/Plant'

vi.mock('../../src/api/client', () => ({ request: vi.fn() }))

describe('Plant loading', () => {
  it('shows the plant-detail placeholders in a busy region on first load', () => {
    vi.mocked(request).mockReturnValue(new Promise(() => {}))
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/plants/3']}>
          <ToastProvider>
            <Routes>
              <Route path="/plants/:id" element={<Plant />} />
            </Routes>
          </ToastProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    )

    const status = screen.getByRole('status')
    expect(status).toHaveTextContent('Loading this plant…')
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull()
  })
})
