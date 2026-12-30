import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import Skeleton from '../../../src/components/ui/Skeleton'

describe('Skeleton', () => {
  it('hides the placeholder block from assistive tech', () => {
    const { container } = render(<Skeleton className="h-4 w-20" />)
    const block = container.firstElementChild

    expect(block).toHaveAttribute('aria-hidden', 'true')
    expect(block).toHaveClass('skeleton-shimmer', 'h-4', 'w-20')
  })

  it('rounds the round variant fully (avatars, pills)', () => {
    const { container } = render(<Skeleton variant="round" className="w-10 h-10" />)
    expect(container.firstElementChild).toHaveClass('rounded-full')
  })

  describe('Text', () => {
    it('renders the requested number of hidden lines', () => {
      const { container } = render(<Skeleton.Text lines={3} />)
      const wrapper = container.firstElementChild

      expect(wrapper).toHaveAttribute('aria-hidden', 'true')
      expect(wrapper?.querySelectorAll('.skeleton-shimmer')).toHaveLength(3)
    })
  })

  describe('Rows', () => {
    it('renders three hidden avatar rows by default', () => {
      const { container } = render(<Skeleton.Rows />)
      const wrapper = container.firstElementChild

      expect(wrapper).toHaveAttribute('aria-hidden', 'true')
      expect(wrapper?.querySelectorAll('.rounded-full.skeleton-shimmer.w-9')).toHaveLength(3)
    })

    it('renders the requested number of rows', () => {
      const { container } = render(<Skeleton.Rows count={5} />)
      expect(container.firstElementChild?.children).toHaveLength(5)
    })
  })

  describe('Card', () => {
    it('frames its shapes without exposing them to assistive tech', () => {
      const { container } = render(
        <Skeleton.Card>
          <Skeleton className="h-4" />
        </Skeleton.Card>,
      )
      expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true')
    })
  })

  describe('Status', () => {
    it('announces the load by itself, with nothing to see', () => {
      render(<Skeleton.Status label="Opening the house…" />)

      expect(screen.getByRole('status')).toHaveTextContent('Opening the house…')
      expect(screen.getByRole('status')).toHaveClass('sr-only')
    })
  })

  describe('Region', () => {
    // A load that finishes in a few frames would otherwise flash the
    // placeholders; the reveal utility keeps them invisible for a beat first.
    it('holds the placeholders back briefly so fast loads never flash them', () => {
      render(
        <Skeleton.Region label="Loading plants…">
          <Skeleton className="h-4" />
        </Skeleton.Region>,
      )

      expect(document.querySelector('[aria-busy="true"]')).toHaveClass('skeleton-reveal')
    })

    it('marks the loading region busy and announces one polite status', () => {
      render(
        <Skeleton.Region label="Loading plants…">
          <Skeleton className="h-4" />
        </Skeleton.Region>,
      )
      const status = screen.getByRole('status')

      expect(status).toHaveTextContent('Loading plants…')
      expect(status.closest('[aria-busy]')).toBeNull()
      expect(document.querySelector('[aria-busy="true"]')).not.toBeNull()
      expect(screen.getAllByRole('status')).toHaveLength(1)
    })

    it('passes layout classes through to the region', () => {
      render(
        <Skeleton.Region label="Loading" className="grid grid-cols-2">
          <Skeleton />
        </Skeleton.Region>,
      )
      expect(document.querySelector('[aria-busy="true"]')).toHaveClass('grid', 'grid-cols-2')
    })
  })
})
