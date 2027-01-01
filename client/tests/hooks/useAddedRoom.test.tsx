import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { AddSpaceProvider } from '../../src/context/AddSpaceContext'
import { useAddedRoom } from '../../src/hooks/useAddedRoom'
import { useAddSpace } from '../../src/hooks/useAddSpace'

type Shown = { isRoomOpen: boolean; roomIds: number[] | null }

function setup(initial: Partial<Shown> = {}) {
  const onAdded = vi.fn()
  let shown: Shown = { isRoomOpen: true, roomIds: [1, 2], ...initial }
  const { result, rerender } = renderHook(
    (props: Shown) => {
      useAddedRoom({ ...props, onAdded })
      return useAddSpace()
    },
    { initialProps: shown, wrapper: AddSpaceProvider },
  )
  return {
    onAdded,
    openDialog: () => act(() => result.current.open()),
    closeDialog: () => act(() => result.current.close()),
    update: (next: Partial<Shown>) => {
      shown = { ...shown, ...next }
      rerender(shown)
    },
  }
}

describe('useAddedRoom', () => {
  it('opens a room added with another open, once Add a space has closed and not before', () => {
    const { onAdded, openDialog, closeDialog, update } = setup()
    openDialog()
    update({ roomIds: [1, 2, 3] })
    expect(onAdded).not.toHaveBeenCalled()

    closeDialog()
    expect(onAdded.mock.calls).toEqual([[3]])
  })

  it('opens the last of several', () => {
    const { onAdded, openDialog, closeDialog, update } = setup()
    openDialog()
    update({ roomIds: [1, 2, 3] })
    update({ roomIds: [1, 2, 3, 4] })
    closeDialog()
    expect(onAdded.mock.calls).toEqual([[4]])
  })

  it('leaves the house as it is when no room is open', () => {
    const { onAdded, openDialog, closeDialog, update } = setup({ isRoomOpen: false })
    openDialog()
    update({ roomIds: [1, 2, 3] })
    closeDialog()
    expect(onAdded).not.toHaveBeenCalled()
  })

  it('opens nothing for a room that came any other way, or that has gone again', () => {
    const { onAdded, openDialog, closeDialog, update } = setup()
    update({ roomIds: [1, 2, 3] })
    openDialog()
    closeDialog()
    expect(onAdded).not.toHaveBeenCalled()

    openDialog()
    update({ roomIds: [1, 2, 3, 4] })
    update({ roomIds: [1, 2, 3] })
    closeDialog()
    expect(onAdded).not.toHaveBeenCalled()
  })

  it('opens a room once, not again the next time the dialog closes', () => {
    const { onAdded, openDialog, closeDialog, update } = setup()
    openDialog()
    update({ roomIds: [1, 2, 3] })
    closeDialog()
    openDialog()
    closeDialog()
    expect(onAdded).toHaveBeenCalledOnce()
  })
})
