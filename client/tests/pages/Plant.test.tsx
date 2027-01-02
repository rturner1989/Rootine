import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { request } from '../../src/api/client'
import { queryKeys } from '../../src/api/queryKeys'
import { ToastProvider } from '../../src/context/ToastContext'
import { NotFoundError } from '../../src/errors/NotFoundError'
import { ServerError } from '../../src/errors/ServerError'
import Plant from '../../src/pages/Plant'
import { plantRecord, spaceRecord } from '../helpers/records'

vi.mock('../../src/api/client', () => ({ request: vi.fn() }))
vi.mock('../../src/hooks/useAuth', () => ({ useAuth: () => ({ user: { timezone: 'UTC' } }) }))

function renderPlant(path = '/plants/3', prepare = (_client: QueryClient) => {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 120_000 } } })
  prepare(client)
  const router = createMemoryRouter(
    [
      { path: '/plants/:id', element: <Plant /> },
      { path: '/spaces/:spaceId/plants/:id', element: <Plant /> },
      { path: '/', element: <p>Home page</p> },
    ],
    { initialEntries: ['/', path] },
  )
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </QueryClientProvider>,
  )
  return { client, router }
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

describe("The plant's address", () => {
  const plantIn = (spaceId: number) =>
    plantRecord({ id: 3, nickname: 'Monty', space_id: spaceId, space: spaceRecord({ id: spaceId, name: 'Kitchen' }) })

  function serve(plant: ReturnType<typeof plantIn>) {
    vi.mocked(request).mockImplementation(async (path) => (path === '/api/v1/plants/3' ? plant : []) as never)
  }

  it.each(['/plants/3', '/spaces/8/plants/3'])('is left alone at %s, for a plant in room 8', async (path) => {
    serve(plantIn(8))
    const { router } = renderPlant(path)

    expect(await screen.findByRole('link', { name: 'Kitchen' })).toHaveAttribute('href', '/spaces/8')
    expect(router.state.location.pathname).toBe(path)
  })

  it('does not go back to the old room on a copy from before the move, while the server answers or fails', async () => {
    let fail = (_error: Error) => {}
    vi.mocked(request).mockImplementation((path) =>
      path === '/api/v1/plants/3' ? new Promise((_, reject) => (fail = reject)) : Promise.resolve([] as never),
    )
    const { router } = renderPlant('/spaces/8/plants/3', (client) =>
      client.setQueryData(queryKeys.plants.detail(3), plantIn(2)),
    )
    expect(await screen.findByRole('link', { name: 'Kitchen' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/spaces/8/plants/3')

    await act(async () => fail(new ServerError()))
    expect(router.state.location.pathname).toBe('/spaces/8/plants/3')
  })

  it('asks the server about a room its fresh copy does not have, and stays if the copy was wrong', async () => {
    serve(plantIn(8))
    const { client, router } = renderPlant('/spaces/8/plants/3', (kept) =>
      kept.setQueryData(queryKeys.plants.detail(3), plantIn(2)),
    )
    const moves = vi.fn()
    router.subscribe(moves)

    await waitFor(() => expect(client.getQueryData(queryKeys.plants.detail(3))).toMatchObject({ space_id: 8 }))
    await waitFor(() => expect(screen.getByRole('link', { name: 'Kitchen' })).toHaveAttribute('href', '/spaces/8'))
    expect(router.state.location.pathname).toBe('/spaces/8/plants/3')
    expect(moves).not.toHaveBeenCalled()
  })

  it('follows a plant that is in another room, in place, then or while its page is open', async () => {
    serve(plantIn(8))
    const { client, router } = renderPlant('/spaces/2/plants/3')
    await waitFor(() => expect(router.state.location.pathname).toBe('/spaces/8/plants/3'))

    serve(plantIn(9))
    await act(() => client.invalidateQueries())
    await waitFor(() => expect(router.state.location.pathname).toBe('/spaces/9/plants/3'))

    await act(() => router.navigate(-1))
    expect(screen.getByText('Home page')).toBeInTheDocument()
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
