import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import WeatherPill from '../../../src/components/spaces/WeatherPill'

function pillFor(scheme: string) {
  render(<WeatherPill icon="☀" label="22° · clear" scheme={scheme} />)
  return screen.getByText('22° · clear').parentElement
}

describe('WeatherPill', () => {
  it('renders the label with the icon hidden from assistive tech', () => {
    render(<WeatherPill icon="☀" label="22° · clear" scheme="heat" />)
    expect(screen.getByText('22° · clear')).toBeInTheDocument()
    expect(screen.getByText('☀')).toHaveAttribute('aria-hidden', 'true')
  })

  it('paints heat in the sunshine palette rather than sky', () => {
    expect(pillFor('heat')).toHaveClass('text-sunshine-deep')
  })

  it('paints frost in the frost palette', () => {
    expect(pillFor('frost')).toHaveClass('text-frost-deep')
  })

  it('falls back to sky for a scheme it does not know', () => {
    expect(pillFor('volcanic')).toHaveClass('text-sky-deep')
  })
})
