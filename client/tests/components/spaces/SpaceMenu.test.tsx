import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import SpaceMenu from '../../../src/components/spaces/SpaceMenu'
import SpaceActionsContext from '../../../src/context/SpaceActionsContext'
import { spaceRecord } from '../../helpers/records'
import { spaceActionsStub } from '../../helpers/spaceActions'

describe('SpaceMenu', () => {
  it('offers Edit space, Archive space and Delete space, the last in red, each handed the space', () => {
    const space = spaceRecord({ id: 4, name: 'Kitchen' })
    const spaceActions = spaceActionsStub()
    render(
      <SpaceActionsContext.Provider value={spaceActions}>
        <SpaceMenu space={space} label="Kitchen actions" />
      </SpaceActionsContext.Provider>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Kitchen actions' }))
    const items = screen.getAllByRole('menuitem')
    expect(items.map((item) => item.textContent)).toEqual(['Edit space', 'Archive space', 'Delete space'])
    expect(items[2].className).toContain('text-coral-deep')
    expect(screen.getByRole('separator')).toBeInTheDocument()

    fireEvent.click(items[2])
    expect(spaceActions.deleteSpace).toHaveBeenCalledWith(space)
    expect(spaceActions.editSpace).not.toHaveBeenCalled()
  })
})
