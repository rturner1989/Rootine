import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { useToast } from '../../../src/context/ToastContext'
import type { useAddPlant } from '../../../src/hooks/useAddPlant'

const { openAddPlant, createSpace } = vi.hoisted(() => ({ openAddPlant: vi.fn(), createSpace: vi.fn() }))

// AddSpaceDialog only calls `open` from useAddPlant.
vi.mock('../../../src/hooks/useAddPlant', (): { useAddPlant: () => Pick<ReturnType<typeof useAddPlant>, 'open'> } => ({
  useAddPlant: () => ({ open: openAddPlant }),
}))

// AddSpaceDialog only reads the lists' `data` and the mutation's `mutateAsync`.
vi.mock('../../../src/hooks/useSpaces', () => ({
  useSpacePresets: () => ({
    data: [{ name: 'Greenhouse', icon: 'greenhouse', category: 'outdoor', open_to_rain: false }],
  }),
  useSpaces: () => ({ data: [{ id: 1, name: 'Bedroom' }] }),
  useCreateSpace: () => ({ mutateAsync: createSpace }),
}))

// AddSpaceDialog only reads error/success from useToast.
vi.mock(
  '../../../src/context/ToastContext',
  (): { useToast: () => Pick<ReturnType<typeof useToast>, 'error' | 'success'> } => ({
    useToast: () => ({ error: vi.fn(), success: vi.fn() }),
  }),
)

import AddSpaceDialog from '../../../src/components/spaces/AddSpaceDialog'
import { AddSpaceProvider } from '../../../src/context/AddSpaceContext'
import { useAddSpace } from '../../../src/hooks/useAddSpace'

// Stands in for any page but House, and for the layout that mounts the dialog.
function AnyPage() {
  const { open, openKey } = useAddSpace()
  return (
    <>
      <button type="button" onClick={open}>
        open dialog
      </button>
      <AddSpaceDialog key={openKey} />
    </>
  )
}

function renderDialog() {
  render(
    <AddSpaceProvider>
      <AnyPage />
    </AddSpaceProvider>,
  )
  fireEvent.click(screen.getByText('open dialog'))
}

describe('AddSpaceDialog', () => {
  it('walks identity → environment → create → add-plants hand-off', async () => {
    const created = { id: 42, name: 'Greenhouse', icon: 'plant' }
    createSpace.mockResolvedValue(created)
    renderDialog()

    const continueBtn = screen.getByRole('button', { name: /Continue/ })
    expect(continueBtn).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Greenhouse' } })
    expect(continueBtn).toBeEnabled()
    fireEvent.click(continueBtn)

    fireEvent.click(screen.getByRole('button', { name: /Add space/ }))
    expect(createSpace).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Greenhouse', category: 'indoor', light_level: 'medium' }),
    )

    expect(await screen.findByText(/Greenhouse added/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Add a plant/ }))
    expect(openAddPlant).toHaveBeenCalledWith({ defaultSpaceId: 42 })
  })

  it('starts a greenhouse closed to rain and saves it that way', async () => {
    createSpace.mockResolvedValue({ id: 42, name: 'Greenhouse', icon: 'greenhouse' })
    renderDialog()
    expect(screen.queryByRole('switch')).not.toBeInTheDocument()

    fireEvent.click(screen.getByText('Greenhouse'))
    expect(screen.getByRole('switch', { name: 'Open to rain' })).toHaveAttribute('aria-checked', 'false')

    fireEvent.click(screen.getByRole('button', { name: /Continue/ }))
    fireEvent.click(screen.getByRole('button', { name: /Add space/ }))
    expect(createSpace).toHaveBeenCalledWith(expect.objectContaining({ category: 'outdoor', open_to_rain: false }))
    expect(await screen.findByText(/Greenhouse added/)).toBeInTheDocument()
  })

  it('blocks a duplicate name with an inline error', () => {
    renderDialog()
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Bedroom' } })
    expect(screen.getByText(/already in your list/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Continue/ })).toBeDisabled()
  })

  it('starts empty the next time it opens', () => {
    renderDialog()
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Loft' } })
    fireEvent.click(screen.getByRole('button', { name: 'Close Add a space' }))

    fireEvent.click(screen.getByText('open dialog'))
    expect(screen.getByLabelText('Name')).toHaveValue('')
  })
})
