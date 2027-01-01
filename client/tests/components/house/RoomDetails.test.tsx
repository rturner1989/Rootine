import { fireEvent, render, screen, within } from '@testing-library/react'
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

vi.mock('../../../src/hooks/useAddPlant', () => ({ useAddPlant: () => ({ open: vi.fn() }) }))
vi.mock('../../../src/components/home/PlantTile', () => ({
  default: ({ plant, isLit, onLight }: PlantTileProps) => (
    <li data-lit={isLit} onPointerEnter={() => onLight?.(plant.id, true)}>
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
  const details = (
    <RoomDetails room={{ space, plants, waiting }} headingRef={createRef()} litPlantId={litPlantId} onLight={onLight} />
  )
  return { ...render(details, { wrapper }), onLight }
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

  it('lists every plant in the order it is given', () => {
    renderRoom([MONTY, FERN])

    const tiles = within(screen.getByRole('list')).getAllByRole('listitem')
    expect(tiles.map((tile) => tile.textContent)).toEqual(['Monty', 'Fern'])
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

    expect(screen.getByText('No plants in this room yet. Use Add a plant, top right.')).toBeInTheDocument()
    expect(screen.queryByText(/All quiet/)).toBeNull()
    expect(screen.queryByRole('list')).toBeNull()
  })
})
