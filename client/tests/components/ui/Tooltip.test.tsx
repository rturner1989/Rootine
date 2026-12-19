import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactElement } from 'react'
import { describe, expect, it } from 'vitest'
import Tooltip from '../../../src/components/ui/Tooltip'

function renderWithTrigger(ui: ReactElement) {
  return render(<button type="button">Trigger{ui}</button>)
}

// Closing fades the bubble out before it unmounts.
async function expectTooltipGone() {
  await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())
}

describe('Tooltip', () => {
  it('does not render the bubble until the trigger is hovered', () => {
    renderWithTrigger(<Tooltip>Organiser</Tooltip>)
    expect(screen.queryByRole('tooltip')).toBeNull()
  })

  it('renders into document.body on mouseenter and removes on mouseleave', async () => {
    renderWithTrigger(<Tooltip>Organiser</Tooltip>)
    const trigger = screen.getByRole('button', { name: /Trigger/ })

    fireEvent.mouseEnter(trigger)
    const tooltip = screen.getByRole('tooltip')
    expect(tooltip).toHaveTextContent('Organiser')
    expect(tooltip.parentElement).toBe(document.body)

    fireEvent.mouseLeave(trigger)
    await expectTooltipGone()
  })

  it('reveals on focusin and hides on focusout', async () => {
    renderWithTrigger(<Tooltip>Bell</Tooltip>)
    const trigger = screen.getByRole('button', { name: /Trigger/ })

    fireEvent.focusIn(trigger)
    expect(screen.getByRole('tooltip')).toHaveTextContent('Bell')

    fireEvent.focusOut(trigger)
    await expectTooltipGone()
  })

  it('stays hidden after a touch tap, then shows again for keyboard focus', () => {
    renderWithTrigger(<Tooltip>Notifications</Tooltip>)
    const trigger = screen.getByRole('button', { name: /Trigger/ })

    fireEvent.pointerDown(trigger, { pointerType: 'touch' })
    fireEvent.mouseEnter(trigger)
    fireEvent.focusIn(trigger)
    expect(screen.queryByRole('tooltip')).toBeNull()

    fireEvent.focusOut(trigger)
    fireEvent.focusIn(trigger)
    expect(screen.getByRole('tooltip')).toHaveTextContent('Notifications')
  })

  it('disables pointer-events so it never blocks the trigger', () => {
    renderWithTrigger(<Tooltip>Notifications</Tooltip>)
    fireEvent.mouseEnter(screen.getByRole('button', { name: /Trigger/ }))
    expect(screen.getByRole('tooltip').className).toMatch(/pointer-events-none/)
  })

  it('positions via inline style for the requested placement', () => {
    renderWithTrigger(<Tooltip placement="bottom-end">Today</Tooltip>)
    fireEvent.mouseEnter(screen.getByRole('button', { name: /Trigger/ }))
    const tooltip = screen.getByRole('tooltip')
    // bottom-end uses `top` + `right` — never `left`.
    expect(tooltip.style.top).not.toBe('')
    expect(tooltip.style.right).not.toBe('')
    expect(tooltip.style.left).toBe('')
  })
})
