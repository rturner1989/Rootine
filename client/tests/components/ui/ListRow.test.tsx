import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import ListRow from '../../../src/components/ui/ListRow'

describe('ListRow', () => {
  it('shows the title, the line under it and the trailing control', () => {
    render(
      <ListRow icon="💧" title="Watering" description="Every 7 days" trailing={<button type="button">Edit</button>} />,
    )

    expect(screen.getByText('Watering')).toBeInTheDocument()
    expect(screen.getByText('Every 7 days')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument()
  })

  it('keeps the icon out of the accessibility tree', () => {
    render(<ListRow icon="💧" title="Watering" />)
    expect(screen.getByText('💧')).toHaveAttribute('aria-hidden', 'true')
  })

  it('gives the description an id a control can point at', () => {
    render(
      <ListRow size="sm" icon="🔔" title="Care reminders" description="A daily nudge" descriptionId="reminders-meta" />,
    )
    expect(screen.getByText('A daily nudge')).toHaveAttribute('id', 'reminders-meta')
  })

  it('draws a settings line at the small size and a care line at the default', () => {
    const { container, rerender } = render(<ListRow size="sm" icon="🔔" title="Care reminders" />)
    expect(container.firstChild).toHaveClass('border-t', 'border-paper-edge')
    expect(screen.getByText('🔔')).toHaveClass('w-[30px]', 'bg-mint')

    rerender(<ListRow icon="💧" title="Watering" />)
    expect(container.firstChild).toHaveClass('border-b', 'border-mint')
    expect(screen.getByText('💧')).toHaveClass('w-10', 'bg-paper-deep')
  })

  it('takes the caller tint over the size default', () => {
    render(<ListRow size="sm" icon="🏆" tint="bg-sunshine/20 text-sunshine-deep" title="Achievements" />)
    expect(screen.getByText('🏆')).toHaveClass('bg-sunshine/20')
  })
})
