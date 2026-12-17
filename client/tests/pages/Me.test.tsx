import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { request } from '../../src/api/client'
import { ToastProvider } from '../../src/context/ToastContext'
import Me from '../../src/pages/Me'

vi.mock('../../src/api/client', () => ({ request: vi.fn() }))
vi.mock('../../src/hooks/useAuth', () => ({ useAuth: () => ({ user: null, logout: vi.fn(), updateUser: vi.fn() }) }))

describe('Me loading', () => {
  it('shows the settings placeholders in a busy region on first load', () => {
    vi.mocked(request).mockReturnValue(new Promise(() => {}))
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <ToastProvider>
            <Me />
          </ToastProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    )

    const status = screen.getByRole('status')
    expect(status).toHaveTextContent('Loading your settings…')
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull()
  })
})
