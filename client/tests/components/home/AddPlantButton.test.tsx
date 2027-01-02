import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import AddPlantButton from '../../../src/components/home/AddPlantButton'
import { spaceRecord } from '../../helpers/records'

const { openAddPlant } = vi.hoisted(() => ({ openAddPlant: vi.fn() }))
vi.mock('../../../src/hooks/useAddPlant', () => ({ useAddPlant: () => ({ open: openAddPlant }) }))

it('is named for its room, and opens Add a plant with that room chosen', () => {
  render(<AddPlantButton space={spaceRecord({ id: 4, name: 'kitchen' })} variant="primary" />)

  fireEvent.click(screen.getByRole('button', { name: 'Add a plant to Kitchen' }))
  expect(openAddPlant).toHaveBeenCalledWith({ defaultSpaceId: 4 })
})
