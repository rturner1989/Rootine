import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import MinWidthNotice from '../../src/components/MinWidthNotice'

describe('MinWidthNotice', () => {
  it('explains the minimum width and that a mobile app is coming', () => {
    render(<MinWidthNotice />, { wrapper: MemoryRouter })
    expect(screen.getByRole('heading', { name: 'Rootine is made for bigger screens.' })).toBeInTheDocument()
    expect(screen.getByText('A mobile app is on the way.')).toBeInTheDocument()
  })

  // globals.css owns when it shows; the class is the hook that rule targets.
  it('carries the class the min-width media rule shows and hides', () => {
    render(<MinWidthNotice />, { wrapper: MemoryRouter })
    expect(screen.getByRole('region', { name: 'Rootine is made for bigger screens.' })).toHaveClass('min-width-notice')
  })
})
