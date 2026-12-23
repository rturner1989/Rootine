import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import SideCard from '../../../src/components/home/SideCard'

describe('SideCard', () => {
  it('heads its content with the title and the count beside it', () => {
    render(
      <SideCard title="Milestones" meta="3 earned">
        <p>Medals</p>
      </SideCard>,
    )

    expect(screen.getByRole('heading', { level: 2, name: 'Milestones' })).toBeInTheDocument()
    expect(screen.getByText('3 earned')).toBeInTheDocument()
    expect(screen.getByText('Medals')).toBeInTheDocument()
  })
})
