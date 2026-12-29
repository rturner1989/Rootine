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

function SwallowsEscape() {
  return (
    <button
      type="button"
      onKeyDown={(event) => {
        if (event.key === 'Escape') event.preventDefault()
      }}
    >
      Menu
    </button>
  )
}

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

  it('goes back on Escape', () => {
    const onClose = vi.fn()
    render(
      <DetailsColumn label="Monty" onClose={onClose}>
        <p>Details</p>
      </DetailsColumn>,
    )

    fireEvent.keyDown(screen.getByRole('button', { name: 'Back to the house' }), { key: 'Escape' })
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('leaves Escape to something inside that has handled it', () => {
    const onClose = vi.fn()
    render(
      <DetailsColumn label="Monty" onClose={onClose}>
        <SwallowsEscape />
      </DetailsColumn>,
    )

    fireEvent.keyDown(screen.getByRole('button', { name: 'Menu' }), { key: 'Escape' })
    fireEvent.keyDown(screen.getByRole('button', { name: 'Menu' }), { key: 'Enter' })
    expect(onClose).not.toHaveBeenCalled()
  })
})
