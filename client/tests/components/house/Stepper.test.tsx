import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import Stepper from '../../../src/components/house/Stepper'

const button = (name: string) => screen.getByRole('button', { name })

describe('Stepper', () => {
  it('says which room of how many, and goes one way or the other', () => {
    const onStep = vi.fn()
    render(<Stepper index={1} count={3} onStep={onStep} />)
    expect(screen.getByText('Room 2 of 3')).toBeInTheDocument()

    fireEvent.click(button('Next room'))
    fireEvent.click(button('Previous room'))
    expect(onStep.mock.calls).toEqual([[1], [-1]])
  })

  it('has no way on at either end, or with one room', () => {
    const { rerender } = render(<Stepper index={0} count={2} onStep={vi.fn()} />)
    expect(button('Previous room')).toHaveAttribute('aria-disabled', 'true')
    expect(button('Next room')).not.toHaveAttribute('aria-disabled')

    rerender(<Stepper index={1} count={2} onStep={vi.fn()} />)
    expect(button('Previous room')).not.toHaveAttribute('aria-disabled')
    expect(button('Next room')).toHaveAttribute('aria-disabled', 'true')

    rerender(<Stepper index={0} count={1} onStep={vi.fn()} />)
    expect(button('Previous room')).toHaveAttribute('aria-disabled', 'true')
    expect(button('Next room')).toHaveAttribute('aria-disabled', 'true')
  })
})
