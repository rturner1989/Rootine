import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { request } from '../../src/api/client'
import { SpaceActionsProvider, type SpaceActionsProviderProps } from '../../src/context/SpaceActionsContext'
import { ToastProvider } from '../../src/context/ToastContext'
import { ValidationError } from '../../src/errors/ValidationError'
import { useSpaceActions } from '../../src/hooks/useSpaceActions'
import type { Space } from '../../src/types/space'
import { spaceRecord } from '../helpers/records'

vi.mock('../../src/api/client', () => ({ request: vi.fn() }))

const mockedRequest = vi.mocked(request)
const kitchen = spaceRecord({ id: 1, name: 'kitchen' })
const study = spaceRecord({ id: 2, name: 'study' })

const onRender = vi.fn()

function Room({ space }: { space: Space }) {
  const { editSpace, archiveSpace, deleteSpace } = useSpaceActions()
  onRender()
  return (
    <section aria-label={space.name}>
      <button type="button" onClick={() => editSpace(space)}>
        Edit
      </button>
      <button type="button" onClick={() => archiveSpace(space)}>
        Archive
      </button>
      <button type="button" onClick={() => deleteSpace(space)}>
        Delete
      </button>
    </section>
  )
}

const ROOMS = (
  <>
    <Room space={kitchen} />
    <Room space={study} />
  </>
)

function renderRooms(view: SpaceActionsProviderProps['view'] = 'simple') {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <ToastProvider>
          <SpaceActionsProvider view={view}>{ROOMS}</SpaceActionsProvider>
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

function press(room: string, action: string) {
  return userEvent.click(within(screen.getByRole('region', { name: room })).getByRole('button', { name: action }))
}

// Answers each archive when the test says, whatever order they were asked in.
function holdArchives() {
  const answers: Record<string, () => void> = {}
  mockedRequest.mockImplementation((path) => {
    const url = String(path)
    if (!url.endsWith('/archive')) return Promise.resolve([kitchen, study])
    return new Promise((resolve) => {
      answers[url] = () => resolve(kitchen)
    })
  })
  return (id: number) => act(async () => answers[`/api/v1/spaces/${id}/archive`]())
}

describe('SpaceActionsProvider', () => {
  beforeEach(() => {
    onRender.mockClear()
    mockedRequest.mockReset()
    mockedRequest.mockResolvedValue([kitchen, study])
  })

  it('opens the form on the room it was asked for, and on the next one after it', async () => {
    renderRooms()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await press('kitchen', 'Edit')
    expect(await screen.findByLabelText(/^Name/)).toHaveValue('kitchen')
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await press('study', 'Edit')
    expect(await screen.findByLabelText(/^Name/)).toHaveValue('study')
  })

  it('asks before deleting', async () => {
    renderRooms()
    await press('study', 'Delete')

    expect(await screen.findByRole('dialog', { name: /^Delete Study/ })).toBeInTheDocument()
    expect(mockedRequest).not.toHaveBeenCalledWith('/api/v1/spaces/2', expect.anything(), expect.anything())
  })

  it.each([
    [
      'in the Simple view, its list',
      'simple',
      [kitchen, study],
      'Its history is kept. Restore it from Archived spaces.',
    ],
    [
      'on the house, the rail of any open room',
      'house',
      [kitchen, study],
      'Its history is kept. Open any room to restore it from Archived.',
    ],
    ['on a house with no rooms left, nowhere', 'house', [kitchen], 'Its history is kept.'],
  ] as const)('says where an archived room is found: %s', async (_case, view, rooms, words) => {
    mockedRequest.mockImplementation(async (path) => (String(path).endsWith('/archive') ? kitchen : [...rooms]))
    renderRooms(view)
    await press('kitchen', 'Archive')

    expect(await screen.findByText('Kitchen archived')).toBeInTheDocument()
    expect(screen.getByText(words)).toBeInTheDocument()
  })

  it('says what the server said about each of two rooms archived at once', async () => {
    const answer = holdArchives()
    renderRooms()
    await press('kitchen', 'Archive')
    await press('study', 'Archive')

    await answer(1)
    expect(await screen.findByText('Kitchen archived')).toBeInTheDocument()
    expect(screen.queryByText('Study archived')).not.toBeInTheDocument()
    await answer(2)
    expect(await screen.findByText('Study archived')).toBeInTheDocument()
  })

  it.each([
    [
      "the server's own words",
      new ValidationError({ base: 'This space still has plants.' }),
      'This space still has plants.',
    ],
    ['its own when the server gave none', new Error('down'), "Couldn't archive Kitchen"],
  ])('says why a room was not archived, in %s', async (_case, failure, words) => {
    mockedRequest.mockImplementation(async (path) => {
      if (String(path).endsWith('/archive')) throw failure
      return [kitchen, study]
    })
    renderRooms()
    await press('kitchen', 'Archive')

    expect(await screen.findByText(words)).toBeInTheDocument()
  })

  it('does not re-render the rooms when a dialog opens or a room is archived', async () => {
    renderRooms()
    onRender.mockClear()
    await press('study', 'Archive')
    expect(await screen.findByText('Study archived')).toBeInTheDocument()
    await press('kitchen', 'Edit')

    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    expect(onRender).not.toHaveBeenCalled()
  })
})
