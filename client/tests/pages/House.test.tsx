import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link, MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { request } from '../../src/api/client'
import { AddPlantProvider } from '../../src/context/AddPlantContext'
import { AddSpaceProvider } from '../../src/context/AddSpaceContext'
import { ToastProvider } from '../../src/context/ToastContext'
import { useAddSpace } from '../../src/hooks/useAddSpace'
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
  open_to_rain: true,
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

function LocationProbe() {
  const location = useLocation()
  return <output data-testid="location">{location.pathname + location.search}</output>
}

// The layout mounts the dialog; House only opens it.
function AddSpaceProbe() {
  const { isOpen } = useAddSpace()
  return isOpen ? <p>Add a space is open</p> : null
}

function renderHouse(entry = '/house', { storedView }: { storedView?: string } = {}) {
  sessionStorage.clear()
  if (storedView) sessionStorage.setItem('house.view', storedView)
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const view = render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[entry]}>
        <ToastProvider>
          <AddPlantProvider>
            <AddSpaceProvider>
              <House />
              <AddSpaceProbe />
              <LocationProbe />
              <Link to="/">Go to Today</Link>
            </AddSpaceProvider>
          </AddPlantProvider>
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

  it.each(['rooms', 'list'])('lists every room with no search field in the %s view', async (viewName) => {
    serveHouse()
    renderHouse(`/house?view=${viewName}`)

    expect((await screen.findAllByText('Living Room')).length).toBeGreaterThan(0)
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
  })

  it.each(['rooms', 'list'])('opens Add a space from the %s view', async (viewName) => {
    serveHouse()
    renderHouse(`/house?view=${viewName}`)

    await userEvent.click(await screen.findByRole('button', { name: /Add a space/ }))
    expect(screen.getByText('Add a space is open')).toBeInTheDocument()
  })

  it('shows list-row placeholders when the list view is loading', () => {
    mockedRequest.mockReturnValue(new Promise(() => {}))
    const { container } = renderHouse('/house?view=list')

    expect(loadingStatus()).toBeDefined()
    expect(container.querySelector('.grid-cols-\\[40px_1fr_160px_24px\\]')).not.toBeNull()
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

describe('view toggle', () => {
  afterEach(() => mockedRequest.mockReset())

  const radio = (name: RegExp) => screen.getByRole('radio', { name })
  const currentLocation = () => screen.getByTestId('location').textContent

  it('applies a stored List preference on arrival, then switches to Rooms on click', async () => {
    serveHouse()
    renderHouse('/house', { storedView: 'list' })

    await waitFor(() => expect(currentLocation()).toBe('/house?view=list'))
    expect(radio(/List/)).toBeChecked()

    await userEvent.click(radio(/Rooms/))

    expect(radio(/Rooms/)).toBeChecked()
    expect(currentLocation()).toBe('/house')
    expect(sessionStorage.getItem('house.view')).toBe('rooms')
  })

  it('switches List to Rooms and back to List', async () => {
    serveHouse()
    renderHouse()

    await userEvent.click(radio(/List/))
    expect(radio(/List/)).toBeChecked()
    expect(currentLocation()).toBe('/house?view=list')

    await userEvent.click(radio(/Rooms/))
    expect(radio(/Rooms/)).toBeChecked()
    expect(currentLocation()).toBe('/house')

    await userEvent.click(radio(/List/))
    expect(radio(/List/)).toBeChecked()
    expect(currentLocation()).toBe('/house?view=list')
  })

  it('opens a direct ?view=list link in the list view, whatever the stored preference', async () => {
    serveHouse()
    renderHouse('/house?view=list', { storedView: 'rooms' })

    expect(radio(/List/)).toBeChecked()
    expect(currentLocation()).toBe('/house?view=list')
  })

  it('keeps the stored view and the space when a breadcrumb names only the space', async () => {
    serveHouse()
    const scrollIntoView = vi.fn()
    Element.prototype.scrollIntoView = scrollIntoView
    renderHouse('/house?space_id=1', { storedView: 'list' })

    expect(radio(/List/)).toBeChecked()
    await waitFor(() => expect(currentLocation()).toBe('/house?space_id=1&view=list'))
    await screen.findAllByText('Living Room')
    expect(scrollIntoView).not.toHaveBeenCalled()
  })

  // House stays mounted through its exit animation and sees the next route's
  // location; it must not write its view into that URL.
  it('leaves the next page’s URL alone when navigating away with List stored', async () => {
    serveHouse()
    renderHouse('/house', { storedView: 'list' })
    await waitFor(() => expect(currentLocation()).toBe('/house?view=list'))

    await userEvent.click(screen.getByRole('link', { name: 'Go to Today' }))

    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(currentLocation()).toBe('/')
  })

  it('clears the space filter when switching to Rooms', async () => {
    serveHouse()
    renderHouse('/house?view=list&space_id=1')

    await userEvent.click(radio(/Rooms/))

    expect(radio(/Rooms/)).toBeChecked()
    expect(currentLocation()).toBe('/house')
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

describe('editing a space', () => {
  afterEach(() => mockedRequest.mockReset())

  it('opens at the saved value again after a cancelled change', async () => {
    const balcony = { ...LIVING_ROOM, name: 'Balcony', icon: 'balcony', category: 'outdoor', open_to_rain: false }
    mockedRequest.mockImplementation(async (url) => {
      const path = String(url)
      if (path === '/api/v1/spaces') return [balcony]
      if (path.startsWith('/api/v1/spaces') || path === '/api/v1/plants') return []
      return new Promise(() => {})
    })
    renderHouse()

    async function openEdit() {
      await userEvent.click(await screen.findByRole('button', { name: 'Balcony actions' }))
      await userEvent.click(screen.getByRole('menuitem', { name: /Edit/ }))
      return screen.findByRole('switch', { name: 'Open to rain' })
    }

    await userEvent.click(await openEdit())
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    expect(await openEdit()).toHaveAttribute('aria-checked', 'false')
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
