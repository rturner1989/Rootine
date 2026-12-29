import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import SpaceMenu from '../../../src/components/spaces/SpaceMenu'
import { spaceRecord } from '../../helpers/records'

describe('SpaceMenu', () => {
  it('offers Edit space, Archive space and Delete space, the last in red, each handed the space', () => {
    const space = spaceRecord({ id: 4, name: 'Kitchen' })
    const handlers = { onEdit: vi.fn(), onArchive: vi.fn(), onDelete: vi.fn() }
    render(<SpaceMenu space={space} label="Kitchen actions" {...handlers} />)

    fireEvent.click(screen.getByRole('button', { name: 'Kitchen actions' }))
    const items = screen.getAllByRole('menuitem')
    expect(items.map((item) => item.textContent)).toEqual(['Edit space', 'Archive space', 'Delete space'])
    expect(items[2].className).toContain('text-coral-deep')
    expect(screen.getByRole('separator')).toBeInTheDocument()

    fireEvent.click(items[2])
    expect(handlers.onDelete).toHaveBeenCalledWith(space)
    expect(handlers.onEdit).not.toHaveBeenCalled()
  })
})
