import { render, waitFor } from '@testing-library/react'
import { AnimatePresence } from 'motion/react'
import { describe, expect, it } from 'vitest'
import PotRing from '../../../src/components/house/PotRing'

const ringFor = (isDue: boolean) => <AnimatePresence initial={false}>{isDue && <PotRing />}</AnimatePresence>

describe('PotRing', () => {
  it('fades in as care comes due, and out once it is done', async () => {
    const { container, rerender } = render(ringFor(false))

    rerender(ringFor(true))
    const ring = container.querySelector('.care-ring')
    expect(ring).toHaveAttribute('aria-hidden', 'true')
    expect(ring).toHaveStyle({ opacity: '0' })
    await waitFor(() => expect(ring).toHaveStyle({ opacity: '1' }))

    rerender(ringFor(false))
    expect(container.querySelector('.care-ring')).not.toBeNull()
    await waitFor(() => expect(container.querySelector('.care-ring')).toBeNull())
  })

  it('is there at once for a plant already due', () => {
    const { container } = render(ringFor(true))
    expect(container.querySelector('.care-ring')).not.toHaveStyle({ opacity: '0' })
  })
})
