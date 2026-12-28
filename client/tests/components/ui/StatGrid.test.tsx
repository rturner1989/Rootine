import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import StatGrid from '../../../src/components/ui/StatGrid'

const STATS = [
  { label: 'Difficulty', value: 'Beginner' },
  { label: 'Growers here', value: 6 },
  { label: 'Toxicity', value: 'None' },
]

describe('StatGrid', () => {
  it('pairs each label with its value in a description list', () => {
    render(<StatGrid stats={STATS} columns={3} />)

    const terms = screen.getAllByRole('term').map((term) => term.textContent)
    const values = screen.getAllByRole('definition').map((value) => value.textContent)
    expect(terms).toEqual(['Difficulty', 'Growers here', 'Toxicity'])
    expect(values).toEqual(['Beginner', '6', 'None'])
  })

  it('lays the tiles out in the given number of columns', () => {
    const { container } = render(<StatGrid stats={STATS} columns={4} />)
    expect(container.firstChild).toHaveClass('grid-cols-4')
  })
})
