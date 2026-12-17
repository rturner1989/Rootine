import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import SpeciesImage from '../../../src/components/encyclopedia/SpeciesImage'

describe('SpeciesImage', () => {
  it('renders the image when a url is given', () => {
    const { container } = render(<SpeciesImage imageUrl="https://example.com/fern.jpg" />)
    expect(container.querySelector('img')).toHaveAttribute('src', 'https://example.com/fern.jpg')
  })

  it('falls back to the emoji tile when there is no url', () => {
    const { container } = render(<SpeciesImage imageUrl={null} />)
    expect(container.querySelector('img')).toBeNull()
    expect(screen.getByText('🌿')).toBeInTheDocument()
  })

  it('falls back to the emoji tile when the image fails to load', () => {
    const { container } = render(<SpeciesImage imageUrl="https://example.com/gone.jpg" />)
    const img = container.querySelector('img')
    if (!img) throw new Error('expected an <img> to be rendered')
    fireEvent.error(img)
    expect(container.querySelector('img')).toBeNull()
    expect(screen.getByText('🌿')).toBeInTheDocument()
  })

  // A dead link (an expired Perenual URL) fails on every mount; without
  // remembering it, returning to the grid flashes a broken image each time.
  it('goes straight to the fallback on a later mount once a URL has failed', () => {
    const url = 'https://example.com/expired.jpg'
    const first = render(<SpeciesImage imageUrl={url} />)
    const img = first.container.querySelector('img')
    if (!img) throw new Error('expected an <img> to be rendered')
    fireEvent.error(img)
    first.unmount()

    const second = render(<SpeciesImage imageUrl={url} />)

    expect(second.container.querySelector('img')).toBeNull()
    expect(screen.getByText('🌿')).toBeInTheDocument()
  })

  it('forwards className to size the box', () => {
    const { container } = render(
      <SpeciesImage imageUrl="https://example.com/fern.jpg" className="w-full aspect-[1.2]" />,
    )
    const img = container.querySelector('img')
    if (!img) throw new Error('expected an <img> to be rendered')
    expect(img.className).toContain('aspect-[1.2]')
  })
})
