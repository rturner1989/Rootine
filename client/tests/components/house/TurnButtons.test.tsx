import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import TurnButtons from '../../../src/components/house/TurnButtons'

const AT_HOME = { isHidden: false, turned: false, atLeft: false, atRight: false, atAbove: false, atLevel: false }

describe('TurnButtons', () => {
  it('turns and tilts by a step each way, and holds back at a limit while staying focusable', () => {
    const onTurn = vi.fn()
    const onTilt = vi.fn()
    render(<TurnButtons {...AT_HOME} atRight atLevel onTurn={onTurn} onTilt={onTilt} onReset={vi.fn()} />)

    fireEvent.click(screen.getByRole('button', { name: 'Turn left' }))
    fireEvent.click(screen.getByRole('button', { name: 'Turn right' }))
    fireEvent.click(screen.getByRole('button', { name: 'Tilt to look from above' }))
    fireEvent.click(screen.getByRole('button', { name: 'Tilt to look from the side' }))

    expect(onTurn.mock.calls).toEqual([[-1]])
    expect(onTilt.mock.calls).toEqual([[-1]])
    expect(screen.getByRole('button', { name: 'Turn right' })).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByRole('button', { name: 'Turn right' })).not.toBeDisabled()
  })

  it('shows reset view only once the house has moved', () => {
    const { rerender } = render(<TurnButtons {...AT_HOME} onTurn={vi.fn()} onTilt={vi.fn()} onReset={vi.fn()} />)
    expect(screen.queryByRole('button', { name: 'Reset view' })).toBeNull()

    rerender(<TurnButtons {...AT_HOME} turned onTurn={vi.fn()} onTilt={vi.fn()} onReset={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'Reset view' })).toBeInTheDocument()
  })
})
