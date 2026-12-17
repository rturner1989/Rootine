import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { request } from '../../../src/api/client'
import Photos from '../../../src/components/journal/Photos'
import { ToastProvider } from '../../../src/context/ToastContext'

vi.mock('../../../src/api/client', () => ({ request: vi.fn() }))

describe('Photos loading', () => {
  it('shows masonry placeholders in a busy region while the grid first loads', () => {
    vi.mocked(request).mockReturnValue(new Promise(() => {}))
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <ToastProvider>
            <Photos />
          </ToastProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    )

    const status = screen.getByRole('status')
    expect(status).toHaveTextContent('Loading your photos…')
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull()
  })
})
