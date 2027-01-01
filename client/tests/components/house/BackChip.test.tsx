import { fireEvent, render, screen } from '@testing-library/react'
import { useRef } from 'react'
import { describe, expect, it, vi } from 'vitest'
import BackChip, { type BackChipProps } from '../../../src/components/house/BackChip'

function Level({ onClick = vi.fn(), ...kwargs }: Partial<Pick<BackChipProps, 'onClick' | 'takesFocus'>>) {
  const detailsRef = useRef<HTMLDivElement>(null)
  return (
    <>
      <BackChip detailsRef={detailsRef} onClick={onClick} {...kwargs} />
      <div ref={detailsRef} />
    </>
  )
}

const chip = () => screen.getByRole('button', { name: 'Back to the house' })

describe('BackChip', () => {
  it('takes focus as a level opens, and goes up on a press', () => {
    const onClick = vi.fn()
    render(<Level onClick={onClick} />)
    expect(chip()).toHaveFocus()

    fireEvent.click(chip())
    expect(onClick).toHaveBeenCalledOnce()
  })

  it('leaves focus on the page when the page loaded with a level open', () => {
    render(<Level takesFocus={false} />)
    expect(document.body).toHaveFocus()
  })

  it('takes no focus from a dialog that is open over it', () => {
    render(
      <>
        <div role="dialog" aria-modal="true" aria-label="Search" />
        <Level />
      </>,
    )
    expect(document.body).toHaveFocus()
  })
})
