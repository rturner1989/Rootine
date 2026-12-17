import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createRef } from 'react'
import { describe, expect, it, vi } from 'vitest'
import TypedConfirmInput from '../../../src/components/form/TypedConfirmInput'

describe('TypedConfirmInput', () => {
  it('labels the field and describes it with the exact value to type', () => {
    render(
      <TypedConfirmInput label="Type the space's name to confirm" expected="Kitchen" value="" onChange={() => {}} />,
    )

    const input = screen.getByLabelText("Type the space's name to confirm")
    expect(input).toHaveAccessibleDescription('Match exactly: Kitchen')
    expect(input).toHaveAttribute('placeholder', 'Kitchen')
  })

  it('keeps autofill from typing the name for the user', () => {
    render(<TypedConfirmInput label="Confirm" expected="Kitchen" value="" onChange={() => {}} />)
    expect(screen.getByLabelText('Confirm')).toHaveAttribute('autocomplete', 'off')
  })

  it('reports each keystroke as a plain string', async () => {
    const onChange = vi.fn()
    render(<TypedConfirmInput label="Confirm" expected="Kitchen" value="" onChange={onChange} />)

    await userEvent.type(screen.getByLabelText('Confirm'), 'K')

    expect(onChange).toHaveBeenCalledWith('K')
  })

  it('forwards its ref to the input so a dialog can focus it', () => {
    const ref = createRef<HTMLInputElement>()
    render(<TypedConfirmInput ref={ref} label="Confirm" expected="Kitchen" value="" onChange={() => {}} />)
    expect(ref.current).toBe(screen.getByLabelText('Confirm'))
  })
})
