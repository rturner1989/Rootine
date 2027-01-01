import { fireEvent, render, screen } from '@testing-library/react'
import { useEffect, useRef } from 'react'
import { describe, expect, it, vi } from 'vitest'
import DetailsColumn from '../../../src/components/house/DetailsColumn'

function SelfFocusing() {
  const buttonRef = useRef<HTMLButtonElement>(null)
  useEffect(() => buttonRef.current?.focus(), [])
  return (
    <button ref={buttonRef} type="button">
      Fern
    </button>
  )
}

const sectionOf = (name: string) => screen.getByRole('region', { name })

describe('DetailsColumn', () => {
  it('holds what it is given in a region named for it, with a back chip', () => {
    render(
      <DetailsColumn label="Monty" onClose={vi.fn()}>
        <p>Details</p>
      </DetailsColumn>,
    )

    expect(screen.getByRole('region', { name: 'Monty' })).toHaveTextContent('Details')
    expect(screen.getByRole('button', { name: 'Back to the house' })).toBeInTheDocument()
  })

  it('puts focus on the back chip as it opens', () => {
    render(
      <DetailsColumn label="Monty" onClose={vi.fn()}>
        <p>Details</p>
      </DetailsColumn>,
    )

    expect(screen.getByRole('button', { name: 'Back to the house' })).toHaveFocus()
  })

  it('leaves focus where what it holds put it', () => {
    render(
      <DetailsColumn label="2 more in Kitchen" onClose={vi.fn()}>
        <SelfFocusing />
      </DetailsColumn>,
    )

    expect(screen.getByRole('button', { name: 'Fern' })).toHaveFocus()
  })

  it('goes back on the back chip', () => {
    const onClose = vi.fn()
    render(
      <DetailsColumn label="Monty" onClose={onClose}>
        <p>Details</p>
      </DetailsColumn>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Back to the house' }))
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('leaves focus on the page when the page loaded with it open', () => {
    render(
      <DetailsColumn label="Kitchen" takesFocus={false} onClose={vi.fn()}>
        <p>Details</p>
      </DetailsColumn>,
    )

    expect(document.body).toHaveFocus()
  })

  it('takes no focus from a dialog that is open over it', () => {
    render(
      <>
        <div role="dialog" aria-modal="true" aria-label="Search" />
        <DetailsColumn label="Kitchen" onClose={vi.fn()}>
          <p>Details</p>
        </DetailsColumn>
      </>,
    )

    expect(document.body).toHaveFocus()
  })

  it("gives a room everything right of the left block, and a plant the quick look's share", () => {
    const { unmount } = render(
      <DetailsColumn variant="room" label="Kitchen" onClose={vi.fn()}>
        <p>Details</p>
      </DetailsColumn>,
    )
    expect(sectionOf('Kitchen').style.width).toBe('')
    unmount()

    render(
      <DetailsColumn label="Monty" onClose={vi.fn()}>
        <p>Details</p>
      </DetailsColumn>,
    )
    expect(sectionOf('Monty').style.width).toBe('54%')
  })
})
