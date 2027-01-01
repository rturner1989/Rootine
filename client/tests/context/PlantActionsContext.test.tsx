import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useEffect, useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { request } from '../../src/api/client'
import { PlantActionsProvider } from '../../src/context/PlantActionsContext'
import { ToastProvider } from '../../src/context/ToastContext'
import { usePlantActions } from '../../src/hooks/usePlantActions'
import type { Plant } from '../../src/types/plant'
import { plantRecord, spaceRecord } from '../helpers/records'

vi.mock('../../src/api/client', () => ({ request: vi.fn() }))

const mockedRequest = vi.mocked(request)
const kitchen = spaceRecord({ id: 1, name: 'Kitchen' })
const balcony = spaceRecord({ id: 2, name: 'Balcony' })
const created_at = new Date().toISOString()
const monty = plantRecord({ id: 1, nickname: 'Monty', space_id: 2, created_at })
const fern = plantRecord({ id: 2, nickname: 'Fern', space_id: 2, created_at })

const onRender = vi.fn()
const onMove = vi.fn()

function Tile({ plant }: { plant: Plant }) {
  const { editPlant, deletePlant } = usePlantActions()
  onRender()
  return (
    <section aria-label={plant.nickname}>
      <button type="button" onClick={() => editPlant(plant)}>
        Edit
      </button>
      <button type="button" onClick={() => deletePlant(plant)}>
        Delete
      </button>
    </section>
  )
}

function View() {
  const { listenForMoves } = usePlantActions()
  useEffect(() => listenForMoves(onMove), [listenForMoves])
  return <p>The view</p>
}

function Page() {
  const [hasView, setHasView] = useState(true)
  return (
    <>
      {hasView && <View />}
      <button type="button" onClick={() => setHasView(false)}>
        Leave the view
      </button>
    </>
  )
}

const TILES = (
  <>
    <Tile plant={monty} />
    <Tile plant={fern} />
  </>
)

function renderTiles({ strict = false } = {}) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ToastProvider>
        <PlantActionsProvider>
          {TILES}
          <Page />
        </PlantActionsProvider>
      </ToastProvider>
    </QueryClientProvider>,
    { reactStrictMode: strict },
  )
}

function press(plant: string, action: string) {
  return userEvent.click(within(screen.getByRole('region', { name: plant })).getByRole('button', { name: action }))
}

// The save is answered when the test says, with the plant it gives.
function holdSave() {
  let answer: (plant: Plant) => void = () => {}
  mockedRequest.mockImplementation((_path, _schema, options) => {
    if (options?.method !== 'PATCH') return Promise.resolve([kitchen, balcony]) as never
    return new Promise((resolve) => (answer = resolve as typeof answer)) as never
  })
  return (plant: Plant) => act(async () => answer(plant))
}

async function saveMontyIn(room: string) {
  await press('Monty', 'Edit')
  await screen.findByRole('option', { name: room })
  await userEvent.selectOptions(screen.getByLabelText('Space'), room)
  await userEvent.type(screen.getByLabelText(/^Nickname/), 'a')
  await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
}

const noDialog = () => waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

describe('PlantActionsProvider', () => {
  beforeEach(() => {
    onRender.mockClear()
    onMove.mockClear()
    mockedRequest.mockReset()
    mockedRequest.mockResolvedValue([kitchen, balcony])
  })

  it('opens the form on the plant it was asked for, and on the next one after it, with no delete inside', async () => {
    renderTiles()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await press('Monty', 'Edit')
    expect(await screen.findByLabelText(/^Nickname/)).toHaveValue('Monty')
    expect(screen.queryByRole('button', { name: 'Delete plant' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await noDialog()

    await press('Fern', 'Edit')
    expect(await screen.findByLabelText(/^Nickname/)).toHaveValue('Fern')
  })

  it('asks before deleting', async () => {
    renderTiles()
    await press('Fern', 'Delete')

    const dialog = await screen.findByRole('dialog', { name: 'Delete plant' })
    expect(within(dialog).getAllByText('Fern').length).toBeGreaterThan(0)
    expect(mockedRequest).not.toHaveBeenCalledWith('/api/v1/plants/2', expect.anything(), expect.anything())
  })

  it.each([false, true])('tells a view once of a move it saved (Strict Mode: %s)', async (strict) => {
    const answer = holdSave()
    renderTiles({ strict })
    await saveMontyIn('Kitchen')
    expect(onMove).not.toHaveBeenCalled()

    await answer({ ...monty, space_id: 1 })
    expect(onMove).toHaveBeenCalledExactlyOnceWith({ plantId: 1, fromSpaceId: 2, toSpaceId: 1 })
  })

  it('says nothing of a save that left the plant in its room', async () => {
    const answer = holdSave()
    renderTiles()
    await saveMontyIn('Balcony')
    await answer({ ...monty, nickname: 'Montya' })

    await noDialog()
    expect(onMove).not.toHaveBeenCalled()
  })

  it("says nothing of a move whose form was dismissed, and leaves the next plant's form open", async () => {
    const answer = holdSave()
    renderTiles()
    await saveMontyIn('Kitchen')
    await userEvent.keyboard('{Escape}')
    await noDialog()
    await press('Fern', 'Edit')
    await answer({ ...monty, space_id: 1 })

    expect(await screen.findByText('Saved Monty')).toBeInTheDocument()
    expect(screen.getByLabelText(/^Nickname/)).toHaveValue('Fern')
    expect(onMove).not.toHaveBeenCalled()
  })

  it('does not tell a view that has gone', async () => {
    const answer = holdSave()
    renderTiles()
    await saveMontyIn('Kitchen')
    act(() => screen.getByText('Leave the view').click())
    await answer({ ...monty, space_id: 1 })

    await noDialog()
    expect(onMove).not.toHaveBeenCalled()
  })

  it.each(['Edit', 'Delete'])('does not re-render the tiles when %s opens and closes', async (action) => {
    renderTiles()
    onRender.mockClear()
    await press('Monty', action)
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await noDialog()

    expect(onRender).not.toHaveBeenCalled()
  })
})
