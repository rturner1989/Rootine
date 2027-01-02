import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createRef, type ReactNode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import type { PlantTileProps } from '../../../src/components/home/PlantTile'
import RoomDetails from '../../../src/components/house/RoomDetails'
import SpaceActionsContext from '../../../src/context/SpaceActionsContext'
import type { Plant } from '../../../src/types/plant'
import type { Space } from '../../../src/types/space'
import { plantRecord, spaceRecord } from '../../helpers/records'
import { spaceActionsStub } from '../../helpers/spaceActions'

const { openAddPlant } = vi.hoisted(() => ({ openAddPlant: vi.fn() }))
vi.mock('../../../src/hooks/useAddPlant', () => ({ useAddPlant: () => ({ open: openAddPlant }) }))
vi.mock('../../../src/components/home/PlantTile', () => ({
  default: ({ plant, to, isLit, onLight }: PlantTileProps) => (
    <li data-to={to} data-lit={isLit} onPointerEnter={() => onLight?.(plant.id, true)}>
      {plant.nickname}
    </li>
  ),
}))

const KITCHEN = spaceRecord({
  id: 4,
  name: 'Kitchen',
  category: 'indoor',
  light_level: 'bright',
  humidity_level: 'dry',
})
const MONTY = plantRecord({ id: 1, nickname: 'Monty' })
const FERN = plantRecord({ id: 2, nickname: 'Fern' })

function renderRoom(plants: Plant[], waiting: Plant[] = [], space: Space = KITCHEN, litPlantId: number | null = null) {
  const onLight = vi.fn()
  const wrapper = ({ children }: { children: ReactNode }) => (
    <MemoryRouter>
      <SpaceActionsContext.Provider value={spaceActionsStub()}>{children}</SpaceActionsContext.Provider>
    </MemoryRouter>
  )
  const headingRef = createRef<HTMLHeadingElement>()
  const details = (shown: Plant[]) => (
    <RoomDetails
      room={{ space, plants: shown, waiting }}
      headingRef={headingRef}
      litPlantId={litPlantId}
      onLight={onLight}
    />
  )
  const view = render(details(plants), { wrapper })
  return { onLight, showPlants: (shown: Plant[]) => view.rerender(details(shown)) }
}

describe('RoomDetails', () => {
  it('lights the one tile whose plant is pointed at, and passes on a tile that is', () => {
    const { onLight } = renderRoom([MONTY, FERN], [], KITCHEN, FERN.id)
    const [monty, fern] = within(screen.getByRole('list')).getAllByRole('listitem')

    expect(monty).toHaveAttribute('data-lit', 'false')
    expect(fern).toHaveAttribute('data-lit', 'true')
    fireEvent.pointerEnter(monty)
    expect(onLight).toHaveBeenCalledWith(MONTY.id, true)
  })

  it('names the room as the top heading, which can take focus, under what it is like', () => {
    renderRoom([MONTY, FERN])

    expect(screen.getByRole('heading', { level: 1, name: 'Kitchen' })).toHaveAttribute('tabindex', '-1')
    expect(screen.getByText('2 plants · Bright light · dry humidity')).toBeInTheDocument()
  })

  it('lists every plant in the order it is given, each opening under this room', () => {
    renderRoom([MONTY, FERN])

    const tiles = within(screen.getByRole('list')).getAllByRole('listitem')
    expect(tiles.map((tile) => tile.textContent)).toEqual(['Monty', 'Fern'])
    expect(tiles.map((tile) => tile.dataset.to)).toEqual(['/spaces/4/plants/1', '/spaces/4/plants/2'])
  })

  it.each([
    ['names the plants waiting', [MONTY, FERN], 'Monty and Fern are waiting on you.'],
    ['says when none is', [], 'All quiet in here. Everyone is looked after.'],
  ])('%s', (_what, waiting, line) => {
    renderRoom([MONTY, FERN], waiting)
    expect(screen.getByText(line)).toHaveAttribute('aria-live', 'polite')
  })

  it('says how to start an empty room, and nothing of its plants', () => {
    renderRoom([])

    expect(screen.getByRole('heading', { level: 2, name: 'No plants in here yet' })).toBeInTheDocument()
    expect(screen.getByText(/^Bright light and room to spare\./)).toBeInTheDocument()
    expect(screen.queryByText(/All quiet/)).toBeNull()
    expect(screen.queryByRole('list')).toBeNull()
  })

  it('has one Add a plant, in the empty state until there is a plant and beside the name after', async () => {
    const { showPlants } = renderRoom([])

    fireEvent.click(screen.getByRole('button', { name: 'Add a plant to Kitchen' }))
    expect(openAddPlant).toHaveBeenCalledWith({ defaultSpaceId: 4 })
    expect(screen.getByRole('button', { name: 'Kitchen actions' })).toBeInTheDocument()

    showPlants([MONTY])
    await waitFor(() => expect(screen.queryByText('No plants in here yet')).toBeNull())
    expect(screen.getByRole('button', { name: 'Add a plant to Kitchen' })).toBeInTheDocument()
  })

  it("passes focus from the empty state's button to the room's name when the first plant takes it away", async () => {
    const { showPlants } = renderRoom([])
    screen.getByRole('button', { name: 'Add a plant to Kitchen' }).focus()

    showPlants([MONTY])
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'Kitchen' })).toHaveFocus())
  })

  it('leaves focus that is elsewhere alone when the first plant arrives', async () => {
    const { showPlants } = renderRoom([])
    const menu = screen.getByRole('button', { name: 'Kitchen actions' })
    menu.focus()

    showPlants([MONTY])
    await waitFor(() => expect(screen.queryByText('No plants in here yet')).toBeNull())
    expect(menu).toHaveFocus()
  })
})
