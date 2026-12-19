import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MORPH_SETTLED } from '../../../src/utils/motion'

const motionPrefs = vi.hoisted(() => ({ reduced: false }))

type MotionStubProps = {
  children?: ReactNode
  className?: string
  variants?: { animate?: { transition?: { delay?: number } } }
}

// Renders each motion element as a plain element that exposes the entry
// delay its variants carry, so the test reads the timing without animating.
vi.mock('motion/react', () => {
  function stub(tag: string) {
    const Element = tag as 'div'
    return ({ children, className, variants }: MotionStubProps) => (
      <Element className={className} data-entry-delay={variants?.animate?.transition?.delay}>
        {children}
      </Element>
    )
  }
  const motion = new Proxy({ create: () => stub('div') } as Record<string, unknown>, {
    get: (target, prop: string) => (prop in target ? target[prop] : stub(prop)),
  })
  return { motion, useReducedMotionConfig: () => motionPrefs.reduced }
})

import Step0Welcome from '../../../src/components/onboarding/Step0Welcome'

function entryDelays() {
  const text = screen.getByRole('heading', { name: /Say hello to/ }).parentElement
  const caption = screen.getByText('Monstera deliciosa').parentElement
  return [text, caption].map((element) => Number(element?.getAttribute('data-entry-delay')))
}

describe('Step0Welcome', () => {
  afterEach(() => {
    motionPrefs.reduced = false
  })

  it('waits for the card morph to settle before the content fades in', () => {
    render(<Step0Welcome onNext={() => {}} />)
    const [textDelay, captionDelay] = entryDelays()
    expect(textDelay).toBe(MORPH_SETTLED)
    expect(captionDelay).toBeGreaterThan(MORPH_SETTLED)
  })

  it('shows the content at once under reduced motion', () => {
    motionPrefs.reduced = true
    render(<Step0Welcome onNext={() => {}} />)
    expect(entryDelays()).toEqual([0, 0])
  })
})
