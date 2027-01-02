import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import RoomActions from '../../../src/components/home/RoomActions'
import SpaceActionsContext from '../../../src/context/SpaceActionsContext'
import { spaceRecord } from '../../helpers/records'
import { spaceActionsStub } from '../../helpers/spaceActions'

const { openAddPlant } = vi.hoisted(() => ({ openAddPlant: vi.fn() }))
vi.mock('../../../src/hooks/useAddPlant', () => ({ useAddPlant: () => ({ open: openAddPlant }) }))

it('adds a plant to its room, and carries the room menu, both named for the room', () => {
  render(
    <SpaceActionsContext.Provider value={spaceActionsStub()}>
      <RoomActions space={spaceRecord({ id: 4, name: 'kitchen' })} />
    </SpaceActionsContext.Provider>,
  )

  fireEvent.click(screen.getByRole('button', { name: 'Add a plant to Kitchen' }))
  expect(openAddPlant).toHaveBeenCalledWith({ defaultSpaceId: 4 })
  expect(screen.getByRole('button', { name: 'Kitchen actions' })).toBeInTheDocument()
})

it('leaves Add a plant out where the room has it elsewhere, and keeps the menu', () => {
  render(
    <SpaceActionsContext.Provider value={spaceActionsStub()}>
      <RoomActions space={spaceRecord({ id: 4, name: 'kitchen' })} hasAdd={false} />
    </SpaceActionsContext.Provider>,
  )

  expect(screen.queryByRole('button', { name: 'Add a plant to Kitchen' })).toBeNull()
  expect(screen.getByRole('button', { name: 'Kitchen actions' })).toBeInTheDocument()
})
