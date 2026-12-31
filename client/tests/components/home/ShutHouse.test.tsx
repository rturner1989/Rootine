import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import ShutHouse from '../../../src/components/home/ShutHouse'
import { shutPictureUrl } from '../../../src/utils/house/shutPictures'

describe('ShutHouse', () => {
  it.each([true, false])('draws its picture as decoration, lit: %s', (isLit) => {
    const { container } = render(<ShutHouse isLit={isLit} />)

    expect(container.querySelector('img')).toHaveAttribute('src', shutPictureUrl(isLit))
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })

  it('keeps the place, for the drawing to measure, once the picture has gone', () => {
    const slotRef = { current: null as HTMLDivElement | null }
    const { rerender, container } = render(<ShutHouse isLit slotRef={slotRef} />)
    const slot = slotRef.current
    expect(slot).toHaveClass('w-[300px]', 'aspect-square')

    rerender(<ShutHouse isLit slotRef={slotRef} hasPicture={false} />)
    expect(container.querySelector('img')).toBeNull()
    expect(slotRef.current).toBe(slot)
  })

  it('shows what there is to say beside it', () => {
    render(
      <ShutHouse isLit>
        <p>Nobody lives here</p>
      </ShutHouse>,
    )

    expect(screen.getByText('Nobody lives here')).toBeInTheDocument()
  })
})
