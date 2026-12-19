import { fireEvent, render, screen } from '@testing-library/react'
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
})
