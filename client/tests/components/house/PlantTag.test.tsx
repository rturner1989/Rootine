import { render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import PlantTag from '../../../src/components/house/PlantTag'
import { plantRecord } from '../../helpers/records'

const DUE = plantRecord({ id: 5, nickname: 'Monty', health_state: 'struggling', care_due: ['water'] })
const RESTING = plantRecord({ id: 6, nickname: 'Fern', health_state: 'thriving', care_due: [] })

function renderTag(plant = DUE, { isShown = true, hasDot = false } = {}) {
  const onElement = vi.fn()
  return { ...render(<PlantTag plant={plant} isShown={isShown} hasDot={hasDot} onElement={onElement} />), onElement }
}

describe('PlantTag', () => {
  it('names the plant and its state for the eye alone, with nothing to focus', () => {
    const { container } = renderTag()

    expect(screen.getByText('Monty').nextElementSibling).toHaveTextContent('Struggling')
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true')
    expect(container.querySelector('a, button, [tabindex]')).toBeNull()
  })

  it('rings only a plant with care due, so not one left to the rain', () => {
    expect(renderTag(DUE).container.querySelector('.care-ring')).not.toBeNull()
    expect(renderTag(RESTING).container.querySelector('.care-ring')).toBeNull()
    expect(renderTag({ ...RESTING, left_to_rain: true }).container.querySelector('.care-ring')).toBeNull()
  })

  it('fades its ring out once the plant is watered', async () => {
    const { container, rerender } = renderTag(DUE)
    rerender(<PlantTag plant={{ ...DUE, care_due: [] }} isShown hasDot={false} onElement={vi.fn()} />)

    expect(container.querySelector('.care-ring')).not.toBeNull()
    await waitFor(() => expect(container.querySelector('.care-ring')).toBeNull())
  })

  it('keeps its ring and gold dot while the tag itself is hidden', () => {
    const { container } = renderTag(DUE, { isShown: false, hasDot: true })

    expect(container.querySelector('.plant-tag')).toHaveClass('opacity-0')
    expect(container.querySelector('.care-ring')).not.toBeNull()
    expect(container.querySelector('.gold-dot')).not.toBeNull()
  })

  it('puts the tag last, which is the part the stage measures', () => {
    const { container } = renderTag(DUE, { hasDot: true })
    expect(container.firstElementChild?.lastElementChild).toHaveClass('plant-tag')
  })

  it('hands its element over on mount and takes it back on unmount', () => {
    const { container, unmount, onElement } = renderTag()
    expect(onElement).toHaveBeenCalledWith(5, container.firstElementChild)

    unmount()
    expect(onElement).toHaveBeenLastCalledWith(5, null)
  })
})
