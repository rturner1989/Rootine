import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import DeleteSpaceDialog from '../../../src/components/spaces/DeleteSpaceDialog'
import { ToastProvider } from '../../../src/context/ToastContext'
import type { Space } from '../../../src/types/space'

function spaceFixture(overrides: Partial<Space> = {}): Space {
  return {
    id: 4,
    name: 'living room',
    icon: 'couch',
    category: 'indoor',
    light_level: 'medium',
    temperature_level: 'average',
    humidity_level: 'average',
    open_to_rain: true,
    archived_at: null,
    plants_count: 0,
    created_at: '2026-01-01T00:00:00Z',
    ...overrides,
  }
}

const EMPTY_SPACE = spaceFixture()
const OCCUPIED_SPACE = spaceFixture({ plants_count: 3 })

let deleteStatus = 204
const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
  if (url.includes('/api/v1/spaces/4') && init?.method === 'DELETE') {
    return new Response(null, { status: deleteStatus })
  }
  return Response.json({})
})

function renderWithProviders(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>{ui}</ToastProvider>
    </QueryClientProvider>,
  )
}

function deleteRequested() {
  return fetchMock.mock.calls.some(
    ([url, init]) => String(url).includes('/api/v1/spaces/4') && init?.method === 'DELETE',
  )
}

describe('DeleteSpaceDialog', () => {
  beforeEach(() => {
    deleteStatus = 204
    fetchMock.mockClear()
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  describe('an empty space', () => {
    it('deletes with one confirm and asks for no typed name', async () => {
      const onClose = vi.fn()
      renderWithProviders(<DeleteSpaceDialog space={EMPTY_SPACE} open onClose={onClose} />)

      expect(screen.queryByLabelText(/Type the space's name/)).toBeNull()
      expect(screen.getByText(/“Living Room” will be removed/)).toBeInTheDocument()

      fireEvent.click(screen.getByRole('button', { name: /^Delete$/ }))

      await waitFor(() => expect(deleteRequested()).toBe(true))
      await waitFor(() => expect(onClose).toHaveBeenCalled())
    })
  })

  describe('a space with plants', () => {
    it('says how many plants go with it', () => {
      renderWithProviders(<DeleteSpaceDialog space={OCCUPIED_SPACE} open onClose={() => {}} />)
      expect(screen.getByText(/“Living Room” and its 3 plants will be removed/)).toBeInTheDocument()
    })

    it('puts focus in the name field, since typing is the safety step', async () => {
      renderWithProviders(<DeleteSpaceDialog space={OCCUPIED_SPACE} open onClose={() => {}} />)
      await waitFor(() => expect(screen.getByLabelText(/Type the space's name/)).toHaveFocus())
    })

    it('keeps Delete disabled until the exact name is typed', () => {
      renderWithProviders(<DeleteSpaceDialog space={OCCUPIED_SPACE} open onClose={() => {}} />)
      const deleteButton = screen.getByRole('button', { name: /^Delete$/ })
      const input = screen.getByLabelText(/Type the space's name/)
      expect(deleteButton).toBeDisabled()

      fireEvent.change(input, { target: { value: 'Living' } })
      expect(deleteButton).toBeDisabled()

      fireEvent.change(input, { target: { value: 'Living Room' } })
      expect(deleteButton).not.toBeDisabled()
    })

    it('sends no delete when submitted without the name', async () => {
      renderWithProviders(<DeleteSpaceDialog space={OCCUPIED_SPACE} open onClose={() => {}} />)
      fireEvent.submit(screen.getByRole('button', { name: /^Delete$/ }))
      await new Promise((resolve) => setTimeout(resolve, 0))
      expect(deleteRequested()).toBe(false)
    })

    it('deletes once the name matches and tells the caller', async () => {
      const onClose = vi.fn()
      const onDeleted = vi.fn()
      renderWithProviders(<DeleteSpaceDialog space={OCCUPIED_SPACE} open onClose={onClose} onDeleted={onDeleted} />)

      fireEvent.change(screen.getByLabelText(/Type the space's name/), { target: { value: 'Living Room' } })
      fireEvent.click(screen.getByRole('button', { name: /^Delete$/ }))

      await waitFor(() => expect(onDeleted).toHaveBeenCalledWith(OCCUPIED_SPACE))
      await waitFor(() => expect(onClose).toHaveBeenCalled())
    })
  })

  it('stays open to retry when the delete fails', async () => {
    deleteStatus = 500
    const onClose = vi.fn()
    renderWithProviders(<DeleteSpaceDialog space={EMPTY_SPACE} open onClose={onClose} />)

    fireEvent.click(screen.getByRole('button', { name: /^Delete$/ }))

    await waitFor(() => expect(screen.getByText("Couldn't delete Living Room")).toBeInTheDocument())
    expect(onClose).not.toHaveBeenCalled()
  })
})
