import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createRef } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import NoRooms from '../../../src/components/home/NoRooms'
import { AddSpaceProvider } from '../../../src/context/AddSpaceContext'
import { useAddSpace } from '../../../src/hooks/useAddSpace'

const spaces = vi.hoisted(() => ({ archived: [] as { id: number }[] }))
vi.mock('../../../src/hooks/useSpaces', () => ({ useSpaces: () => ({ data: spaces.archived }) }))

function DialogState() {
  return <p>{useAddSpace().isOpen ? 'Adding a space' : 'Not adding'}</p>
}

function renderNoRooms(onOpenArchived = vi.fn()) {
  const headingRef = createRef<HTMLHeadingElement>()
  render(
    <AddSpaceProvider>
      <NoRooms headingRef={headingRef} explanation="Add your first space." onOpenArchived={onOpenArchived} />
      <DialogState />
    </AddSpaceProvider>,
  )
  return { headingRef }
}

describe('NoRooms', () => {
  beforeEach(() => {
    spaces.archived = []
  })

  it('invites a first space', async () => {
    const { headingRef } = renderNoRooms()

    expect(screen.getByRole('heading', { level: 1, name: "Nobody's moved in yet" })).toBe(headingRef.current)
    expect(screen.getByText('Add your first space.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Archived spaces/ })).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Add your first space' }))
    expect(screen.getByText('Adding a space')).toBeInTheDocument()
  })

  it('offers the archived spaces when there are any', async () => {
    spaces.archived = [{ id: 1 }, { id: 2 }]
    const onOpenArchived = vi.fn()
    renderNoRooms(onOpenArchived)

    await userEvent.click(screen.getByRole('button', { name: 'Archived spaces · 2' }))
    expect(onOpenArchived).toHaveBeenCalledOnce()
  })
})
