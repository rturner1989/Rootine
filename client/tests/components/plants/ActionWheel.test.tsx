import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'

const logQuickCare = vi.hoisted(() => vi.fn())
vi.mock('../../../src/hooks/useQuickCare', () => ({ useQuickCare: () => logQuickCare }))
vi.mock('../../../src/hooks/usePhotoPicker', () => ({ usePhotoPicker: () => ({ openPicker: vi.fn() }) }))
vi.mock('../../../src/components/ui/RadialWheel', () => ({
  default: ({ firstOpenSeen, onSpoke }: { firstOpenSeen?: boolean; onSpoke: (id: string) => void }) => (
    <>
      <p>{firstOpenSeen ? 'quick reveal' : 'orbit'}</p>
      <button type="button" onClick={() => onSpoke('water')}>
        Water
      </button>
    </>
  ),
}))

import ActionWheel from '../../../src/components/plants/ActionWheel'

function renderWheel(open: boolean) {
  return <MemoryRouter>{<ActionWheel open={open} onOpenChange={vi.fn()} centered />}</MemoryRouter>
}

describe('ActionWheel', () => {
  it('orbits on the first open and quick-reveals after that', async () => {
    const { rerender } = render(renderWheel(true))
    expect(await screen.findByText('orbit')).toBeInTheDocument()

    rerender(renderWheel(false))
    rerender(renderWheel(true))
    expect(await screen.findByText('quick reveal')).toBeInTheDocument()
  })

  it('logs care and closes when the water spoke is chosen', () => {
    const onOpenChange = vi.fn()
    const plant = { id: 7, nickname: 'Monty' } as Parameters<typeof ActionWheel>[0]['plant']
    render(
      <MemoryRouter>
        <ActionWheel plant={plant} open onOpenChange={onOpenChange} centered />
      </MemoryRouter>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Water' }))

    expect(logQuickCare).toHaveBeenCalledWith('watering')
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  describe('focus return', () => {
    function Opener() {
      const [open, setOpen] = useState(false)
      return (
        <MemoryRouter>
          <button type="button" onClick={() => setOpen(true)}>
            Water Monty
          </button>
          <button type="button">Elsewhere</button>
          <ActionWheel open={open} onOpenChange={setOpen} centered />
          {open ? null : <p>closed</p>}
        </MemoryRouter>
      )
    }

    function openFromRow() {
      const row = screen.getByRole('button', { name: 'Water Monty' })
      row.focus()
      fireEvent.click(row)
      return row
    }

    it('returns focus to the opener when the wheel closes from inside it', async () => {
      render(<Opener />)
      const row = openFromRow()

      const spoke = await screen.findByRole('button', { name: 'Water' })
      spoke.focus()
      fireEvent.click(screen.getByRole('button', { name: 'Close action wheel' }))

      expect(await screen.findByText('closed')).toBeInTheDocument()
      expect(row).toHaveFocus()
    })

    it('returns focus to the opener when focus had fallen to the body', async () => {
      render(<Opener />)
      const row = openFromRow()

      const scrim = await screen.findByRole('button', { name: 'Close action wheel' })
      act(() => (document.activeElement as HTMLElement).blur())
      fireEvent.click(scrim)

      expect(await screen.findByText('closed')).toBeInTheDocument()
      expect(row).toHaveFocus()
    })

    it('returns focus again when the closing scrim takes it during the exit', async () => {
      render(<Opener />)
      const row = openFromRow()

      const scrim = await screen.findByRole('button', { name: 'Close action wheel' })
      fireEvent.click(scrim)
      expect(scrim).toBeInTheDocument()
      scrim.focus()

      await waitFor(() => expect(row).toHaveFocus())
    })

    it('leaves focus alone when something outside the wheel took it', async () => {
      render(<Opener />)
      openFromRow()

      const scrim = await screen.findByRole('button', { name: 'Close action wheel' })
      const elsewhere = screen.getByRole('button', { name: 'Elsewhere' })
      elsewhere.focus()
      fireEvent.click(scrim)

      expect(await screen.findByText('closed')).toBeInTheDocument()
      expect(elsewhere).toHaveFocus()
    })
  })
})
