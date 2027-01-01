import { faXmark } from '@fortawesome/free-solid-svg-icons'
import { fireEvent, render, screen } from '@testing-library/react'
import { createRef } from 'react'
import { describe, expect, it, vi } from 'vitest'
import ActionIcon from '../../../src/components/ui/ActionIcon'

describe('ActionIcon', () => {
  it('renders a button with the label as accessible name', () => {
    render(<ActionIcon icon={faXmark} label="Close menu" />)
    expect(screen.getByRole('button', { name: 'Close menu' })).toBeInTheDocument()
  })

  it('fires onClick when activated', () => {
    const onClick = vi.fn()
    render(<ActionIcon icon={faXmark} label="Close" onClick={onClick} />)
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onClick).toHaveBeenCalledOnce()
  })

  it('applies the requested size — xs renders the 20px wrapper', () => {
    render(<ActionIcon icon={faXmark} label="Tiny" size="xs" />)
    expect(screen.getByRole('button', { name: 'Tiny' }).className).toMatch(/w-5\b.*h-5/)
  })

  it('applies the requested size — md renders the 36px wrapper', () => {
    render(<ActionIcon icon={faXmark} label="Big" size="md" />)
    expect(screen.getByRole('button', { name: 'Big' }).className).toMatch(/w-9\b.*h-9/)
  })

  it('is paper unless told otherwise, the same paper as Action', () => {
    render(<ActionIcon icon={faXmark} label="Chrome" />)
    expect(screen.getByRole('button', { name: 'Chrome' })).toHaveClass('action-paper', 'rounded-full')
  })

  it('at a limit does nothing and says so, but can still hold focus', () => {
    const onClick = vi.fn()
    render(<ActionIcon icon={faXmark} label="Next" isAtLimit onClick={onClick} />)
    const button = screen.getByRole('button', { name: 'Next' })
    fireEvent.click(button)
    button.focus()

    expect(onClick).not.toHaveBeenCalled()
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button).toHaveFocus()
  })

  it('forwards ref to the underlying button', () => {
    const ref = createRef<HTMLButtonElement>()
    render(<ActionIcon ref={ref} icon={faXmark} label="Anchor" />)
    expect(ref.current).toBeInstanceOf(HTMLButtonElement)
    expect(ref.current).toHaveAttribute('aria-label', 'Anchor')
  })

  it('forwards kwargs (aria-haspopup, aria-expanded) to the underlying button', () => {
    render(<ActionIcon icon={faXmark} label="Menu" aria-haspopup="menu" aria-expanded={true} aria-controls="panel-x" />)
    const button = screen.getByRole('button', { name: 'Menu' })
    expect(button).toHaveAttribute('aria-haspopup', 'menu')
    expect(button).toHaveAttribute('aria-expanded', 'true')
    expect(button).toHaveAttribute('aria-controls', 'panel-x')
  })

  it('renders a tooltip by default', () => {
    render(<ActionIcon icon={faXmark} label="With tip" />)
    fireEvent.mouseEnter(screen.getByRole('button', { name: 'With tip' }))
    expect(screen.getByRole('tooltip')).toHaveTextContent('With tip')
  })

  it('suppresses the tooltip when tooltip={false}', () => {
    render(<ActionIcon icon={faXmark} label="Silent" tooltip={false} />)
    fireEvent.mouseEnter(screen.getByRole('button', { name: 'Silent' }))
    expect(screen.queryByRole('tooltip')).toBeNull()
  })

  it('applies the lg size — the 40px wrapper', () => {
    render(<ActionIcon icon={faXmark} label="Next" size="lg" />)
    expect(screen.getByRole('button', { name: 'Next' }).className).toMatch(/w-10\b.*h-10/)
  })

  it('draws the glyph at another size when glyph is given', () => {
    render(<ActionIcon icon={faXmark} label="Remove" glyph="xs" />)
    const button = screen.getByRole('button', { name: 'Remove' })
    expect(button.className).toMatch(/w-7\b.*h-7/)
    expect(button.querySelector('svg')?.getAttribute('class')).toMatch(/w-2\.5 h-2\.5/)
  })

  it('shows a tooltip text apart from the accessible name', () => {
    render(<ActionIcon icon={faXmark} label="Remove Kitchen" tooltip="Remove" />)
    const button = screen.getByRole('button', { name: 'Remove Kitchen' })
    fireEvent.mouseEnter(button)
    expect(screen.getByRole('tooltip')).toHaveTextContent(/^Remove$/)
  })

  it('renders a badge over the glyph', () => {
    render(
      <ActionIcon
        icon={faXmark}
        label="Notifications (3 unread)"
        badge={
          <span aria-hidden="true" data-testid="badge">
            3
          </span>
        }
      />,
    )
    const button = screen.getByRole('button', { name: 'Notifications (3 unread)' })
    expect(button).toContainElement(screen.getByTestId('badge'))
  })

  it('applies the clear scheme: no fill until hovered', () => {
    render(<ActionIcon icon={faXmark} label="Clear" scheme="clear" />)
    const button = screen.getByRole('button', { name: 'Clear' })
    expect(button.className).toMatch(/hover:bg-ink\/10/)
    expect(button.className).not.toMatch(/(^| )bg-/)
  })

  it('applies the floating scheme in ink, not ink-soft', () => {
    render(<ActionIcon icon={faXmark} label="Close photo" scheme="floating" />)
    const button = screen.getByRole('button', { name: 'Close photo' })
    expect(button.className).toMatch(/bg-paper\/90/)
    expect(button.className).toMatch(/ring-1 ring-ink\/10/)
    expect(button.className).toMatch(/(^| )text-ink( |$)/)
    expect(button.className).not.toMatch(/text-ink-soft/)
  })
})
