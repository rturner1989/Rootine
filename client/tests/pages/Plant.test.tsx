import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { request } from '../../src/api/client'
import { ToastProvider } from '../../src/context/ToastContext'
import { NotFoundError } from '../../src/errors/NotFoundError'
import { ServerError } from '../../src/errors/ServerError'
import Plant from '../../src/pages/Plant'
import { plantRecord } from '../helpers/records'

vi.mock('../../src/api/client', () => ({ request: vi.fn() }))
vi.mock('../../src/hooks/useAuth', () => ({ useAuth: () => ({ user: { timezone: 'UTC' } }) }))

function renderPlant() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/plants/3']}>
        <ToastProvider>
          <Routes>
            <Route path="/plants/:id" element={<Plant />} />
            <Route path="/" element={<p>Home page</p>} />
          </Routes>
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('Plant loading', () => {
  afterEach(() => onlineManager.setOnline(true))

  it('shows the plant-detail placeholders in a busy region on first load', () => {
    vi.mocked(request).mockReturnValue(new Promise(() => {}))
    renderPlant()

    const status = screen.getByRole('status')
    expect(status).toHaveTextContent('Loading this plant…')
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull()
  })

  it('keeps the placeholders when the first load is paused offline, never the 404', () => {
    vi.mocked(request).mockClear()
    onlineManager.setOnline(false)
    renderPlant()

    expect(request).not.toHaveBeenCalled()
    expect(screen.getByRole('status')).toHaveTextContent('Loading this plant…')
    expect(screen.queryByText(/in your greenhouse/)).not.toBeInTheDocument()
  })
})

describe('Plant load errors', () => {
  it('shows the not-found state for a 404', async () => {
    vi.mocked(request).mockRejectedValue(new NotFoundError())
    renderPlant()

    expect(await screen.findByRole('heading', { name: /in your greenhouse/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
  })

  it('shows an error state with a retry for any other failure, and retries', async () => {
    vi.mocked(request).mockRejectedValue(new ServerError())
    renderPlant()

    expect(await screen.findByRole('heading', { name: /Couldn't open this plant/ })).toBeInTheDocument()
    expect(screen.queryByText(/in your greenhouse/)).not.toBeInTheDocument()

    vi.mocked(request).mockClear()
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(request).toHaveBeenCalledWith('/api/v1/plants/3', expect.anything())
  })
})

describe('Deleting the plant', () => {
  it('goes Home once it is gone', async () => {
    const plant = plantRecord({ id: 3, nickname: 'Monty', created_at: new Date().toISOString() })
    vi.mocked(request).mockImplementation(async (path, _schema, options) => {
      if (options?.method === 'DELETE') return undefined as never
      return (path === '/api/v1/plants/3' ? plant : []) as never
    })
    renderPlant()

    await userEvent.click(await screen.findByRole('button', { name: /actions/i }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Delete plant' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Delete' }))

    expect(await screen.findByText('Home page')).toBeInTheDocument()
  })
})
