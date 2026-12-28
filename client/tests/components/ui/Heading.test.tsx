import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import Heading from '../../../src/components/ui/Heading'

describe('Heading', () => {
  it('renders the tag it is given', () => {
    render(<Heading as="h2">Schedule</Heading>)
    expect(screen.getByRole('heading', { level: 2, name: 'Schedule' })).toBeInTheDocument()
  })

  it('draws the section variant as the panel face at 18px', () => {
    render(
      <Heading as="h2" variant="section">
        Schedule
      </Heading>,
    )
    const heading = screen.getByRole('heading', { name: 'Schedule' })
    expect(heading).toHaveClass('font-display', 'italic', 'font-semibold', 'text-[18px]')
    expect(heading).not.toHaveClass('text-[22px]')
  })

  it('keeps the panel variant at 22px', () => {
    render(
      <Heading as="h2" variant="panel">
        Care
      </Heading>,
    )
    expect(screen.getByRole('heading', { name: 'Care' })).toHaveClass('text-[22px]')
  })
})
