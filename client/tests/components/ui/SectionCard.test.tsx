import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import SectionCard from '../../../src/components/ui/SectionCard'

describe('SectionCard', () => {
  it('heads its content with the title and the meta beside it', () => {
    render(
      <SectionCard title="Milestones" meta={<span>3 earned</span>}>
        <p>Medals</p>
      </SectionCard>,
    )

    const heading = screen.getByRole('heading', { level: 2, name: 'Milestones' })
    expect(heading).toHaveClass('text-[18px]')
    expect(screen.getByText('3 earned')).toBeInTheDocument()
    expect(screen.getByText('Medals')).toBeInTheDocument()
  })

  it('renders no meta when none is given', () => {
    const { container } = render(
      <SectionCard title="Schedule" meta={false}>
        <p>Rows</p>
      </SectionCard>,
    )
    const header = screen.getByRole('heading', { name: 'Schedule' }).parentElement as HTMLElement
    expect(header.children).toHaveLength(1)
    expect(container.firstChild).toHaveClass('p-5', 'gap-3')
  })

  it('is tighter at the small size', () => {
    const { container } = render(
      <SectionCard title="Next few days" size="sm">
        <p>Days</p>
      </SectionCard>,
    )
    expect(container.firstChild).toHaveClass('p-4', 'gap-2.5')
  })
})
