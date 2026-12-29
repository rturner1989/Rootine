import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import PlantLabel from '../../../src/components/house/PlantLabel'
import { plantRecord } from '../../helpers/records'

function renderLabel(plant = plantRecord(), dot = { hasDot: false, dotPulse: 0 }) {
  const handlers = {
    onChoose: vi.fn(),
    onFocus: vi.fn(),
    onPoint: vi.fn(),
    onBlur: vi.fn(),
    onElement: vi.fn(),
    onButton: vi.fn(),
  }
  const { container, unmount } = render(
    <MemoryRouter>
      <PlantLabel plant={plant} {...dot} {...handlers} />
    </MemoryRouter>,
  )
  return { container, unmount, ...handlers }
}

describe('PlantLabel', () => {
  it('draws nothing for a plant with nothing due, which is never on the house', () => {
    const { container } = renderLabel(plantRecord({ care_due: [] }))
    expect(container.querySelector('.house-label')).toBeNull()
  })

  it('shows a coral callout and the ring for a plant past its day', () => {
    const late = plantRecord({
      id: 5,
      nickname: 'Monty',
      health_state: 'struggling',
      care_due: ['water'],
      days_until_water: -2,
    })
    const { container } = renderLabel(late)

    const button = screen.getByRole('button', { name: 'Monty, struggling, 2 days overdue' })
    expect(button).toHaveTextContent('Monty · 2 days overdue')
    expect(button.className).toContain('bg-coral')
    expect(button.className).toMatch(/focus-visible:ring-on-coral/)
    expect(container.querySelector('.care-ring')).toHaveAttribute('aria-hidden', 'true')
  })

  it('wears the gold dot only when told, pulsing only once a medal was chosen', () => {
    const due = plantRecord({ id: 6, care_due: ['water'], days_until_water: 0 })
    expect(renderLabel(due).container.querySelector('.gold-dot')).toBeNull()
  })

  it('draws the gold dot hidden from screen readers, with the pulse after a choice', () => {
    const due = plantRecord({ id: 6, care_due: ['water'], days_until_water: 0 })
    const { container } = renderLabel(due, { hasDot: true, dotPulse: 0 })
    const dot = container.querySelector('.gold-dot')
    expect(dot).toHaveAttribute('aria-hidden', 'true')
    expect(dot).not.toHaveClass('gold-dot-pulse')

    const chosen = renderLabel(due, { hasDot: true, dotPulse: 2 })
    expect(chosen.container.querySelector('.gold-dot')).toHaveClass('gold-dot-pulse')
  })

  it('cuts a long name short but always keeps the words', () => {
    renderLabel(
      plantRecord({ nickname: 'M'.repeat(40), care_due: ['water', 'feed'], days_until_water: 0, days_until_feed: 0 }),
    )
    const words = screen.getByText(/water and feed today/)
    expect(words.className).toContain('shrink-0')
    expect(screen.getByText('M'.repeat(40)).className).toContain('truncate')
  })

  it('reports a press, focus and the pointer by its plant', () => {
    const { onChoose, onFocus, onPoint } = renderLabel(plantRecord({ id: 8, care_due: ['water'], days_until_water: 0 }))
    const button = screen.getByRole('button')
    fireEvent.click(button)
    fireEvent.focus(button)
    fireEvent.pointerEnter(button)

    expect(onChoose).toHaveBeenCalledWith(8)
    expect(onFocus).toHaveBeenCalledWith(8)
    expect(onPoint).toHaveBeenCalledWith(8)
  })

  it('hands its element and its button to the house on mount and takes them back on unmount', () => {
    const { container, unmount, onElement, onButton } = renderLabel(
      plantRecord({ id: 9, care_due: ['water'], days_until_water: 0 }),
    )
    expect(onElement).toHaveBeenCalledWith(9, container.querySelector('.house-label'))
    expect(onButton).toHaveBeenCalledWith(9, screen.getByRole('button'))

    unmount()
    expect(onElement).toHaveBeenLastCalledWith(9, null)
    expect(onButton).toHaveBeenLastCalledWith(9, null)
  })
})
