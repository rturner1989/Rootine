import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { request } from '../../src/api/client'
import { AddPlantProvider } from '../../src/context/AddPlantContext'
import { SearchProvider } from '../../src/context/SearchContext'
import { ToastProvider } from '../../src/context/ToastContext'
import House from '../../src/pages/House'
import type { Space } from '../../src/types/space'

vi.mock('../../src/api/client', () => ({ request: vi.fn() }))

const mockedRequest = vi.mocked(request)

const LIVING_ROOM = {
  id: 1,
  name: 'Living Room',
  icon: 'couch',
  category: 'indoor',
  light_level: 'medium',
  temperature_level: 'average',
  humidity_level: 'average',
  archived_at: null,
  plants_count: 0,
  created_at: '2026-01-01T00:00:00Z',
} satisfies Space

function serveHouse() {
  mockedRequest.mockImplementation(async (url) => {
    const path = String(url)
    if (path === '/api/v1/spaces') return [LIVING_ROOM]
    if (path.startsWith('/api/v1/spaces')) return []
    if (path === '/api/v1/plants') return []
    return new Promise(() => {})
  })
}

function renderHouse(entry = '/house') {
  sessionStorage.clear()
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const view = render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[entry]}>
        <ToastProvider>
          <SearchProvider>
            <AddPlantProvider>
              <House />
            </AddPlantProvider>
          </SearchProvider>
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return { ...view, client }
}

function loadingStatus() {
  return screen.queryAllByRole('status').find((element) => element.textContent === 'Loading your house…')
}

describe('House loading', () => {
  afterEach(() => mockedRequest.mockReset())

  it('shows room-card placeholders in a busy region on first load', () => {
    mockedRequest.mockReturnValue(new Promise(() => {}))
    renderHouse()

    const status = loadingStatus()
    expect(status).toBeDefined()
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull()
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument()
  })

  it('shows list-row placeholders when the list view is loading', () => {
    mockedRequest.mockReturnValue(new Promise(() => {}))
    const { container } = renderHouse('/house?view=list')

    expect(loadingStatus()).toBeDefined()
    expect(container.querySelector('.grid-cols-\\[40px_1fr_140px_24px\\]')).not.toBeNull()
  })

  it('swaps the placeholders for the rooms, and keeps them on screen through a refetch', async () => {
    serveHouse()
    const { client } = renderHouse()
    expect(await screen.findByText('Living Room')).toBeInTheDocument()
    expect(loadingStatus()).toBeUndefined()

    mockedRequest.mockReturnValue(new Promise(() => {}))
    await act(() => {
      client.invalidateQueries()
    })
    await waitFor(() => expect(client.isFetching()).toBeGreaterThan(0))

    expect(screen.getByText('Living Room')).toBeInTheDocument()
    expect(loadingStatus()).toBeUndefined()
    expect(document.querySelector('[aria-busy="true"]')).toBeNull()
  })
})

describe('arriving from a plant breadcrumb', () => {
  afterEach(() => mockedRequest.mockReset())

  // The crumb names the space but not a view, so House keeps the view the
  // user was in; in rooms that means scrolling to the room they came from.
  it('stays in the rooms view and scrolls the named room into view', async () => {
    serveHouse()
    const scrollIntoView = vi.fn()
    Element.prototype.scrollIntoView = scrollIntoView

    renderHouse('/house?space_id=1')

    await screen.findAllByText('Living Room')
    expect(screen.getByRole('radio', { name: /Rooms/ })).toBeChecked()
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalled())
    expect(scrollIntoView.mock.contexts[0]).toHaveAttribute('id', 'space-1')
  })
})

describe('dialogs', () => {
  afterEach(() => mockedRequest.mockReset())

  it('keys its sibling dialogs apart, so React never reuses one for another', async () => {
    serveHouse()
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      renderHouse()
      await screen.findByText('Living Room')
      const duplicateKeyWarnings = consoleError.mock.calls.filter((call) => String(call[0]).includes('same key'))
      expect(duplicateKeyWarnings).toHaveLength(0)
    } finally {
      consoleError.mockRestore()
    }
  })
})

describe('restoring an archived space', () => {
  afterEach(() => mockedRequest.mockReset())

  it('moves focus to the restored space once it is back in the list', async () => {
    const study = { ...LIVING_ROOM, id: 2, name: 'Study', archived_at: '2026-02-01T00:00:00Z' }
    let restored = false
    mockedRequest.mockImplementation(async (url, _schema, init) => {
      const path = String(url)
      if (path === '/api/v1/spaces/2/archive' && init?.method === 'DELETE') {
        restored = true
        return { ...study, archived_at: null }
      }
      if (path === '/api/v1/spaces') return restored ? [LIVING_ROOM, { ...study, archived_at: null }] : [LIVING_ROOM]
      if (path === '/api/v1/spaces?scope=archived') return restored ? [] : [study]
      if (path === '/api/v1/plants') return []
      return new Promise(() => {})
    })
    renderHouse()

    await userEvent.click(await screen.findByRole('button', { name: /1 archived space/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Restore Study' }))

    await waitFor(() => expect(document.activeElement).toHaveAttribute('id', 'space-2'))
  })
})
