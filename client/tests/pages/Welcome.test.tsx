import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { request } from '../../src/api/client'
import { ToastProvider } from '../../src/context/ToastContext'
import Welcome from '../../src/pages/Welcome'

vi.mock('../../src/api/client', () => ({ request: vi.fn() }))
vi.mock('../../src/hooks/useAuth', () => ({
  useAuth: () => ({
    user: { onboarded: false, onboarding_intent: null },
    updateUser: vi.fn(),
    markOnboarded: vi.fn(),
  }),
}))

describe('Welcome loading', () => {
  it('keeps the wizard card up and shows step placeholders while a resumed step waits on spaces', () => {
    vi.mocked(request).mockReturnValue(new Promise(() => {}))
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/welcome/species']}>
          <ToastProvider>
            <Routes>
              <Route path="/welcome/:step?" element={<Welcome />} />
            </Routes>
          </ToastProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    )

    const status = screen.getByRole('status')
    expect(status).toHaveTextContent('Loading your spaces…')
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull()
  })
})
