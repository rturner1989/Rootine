import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import ToggleChip from '../../../src/components/ui/ToggleChip'

describe('ToggleChip', () => {
  it('announces whether it is pressed', () => {
    const { rerender } = render(
      <ToggleChip pressed={false} onClick={() => {}}>
        Water
      </ToggleChip>,
    )
    expect(screen.getByRole('button', { name: 'Water' })).toHaveAttribute('aria-pressed', 'false')

    rerender(
      <ToggleChip pressed onClick={() => {}}>
        Water
      </ToggleChip>,
    )
    expect(screen.getByRole('button', { name: 'Water' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('toggles by click and by keyboard', async () => {
    const onClick = vi.fn()
    render(
      <ToggleChip pressed={false} onClick={onClick}>
        Water
      </ToggleChip>,
    )
    const chip = screen.getByRole('button', { name: 'Water' })
    await userEvent.click(chip)
    chip.focus()
    await userEvent.keyboard(' ')
    expect(onClick).toHaveBeenCalledTimes(2)
  })

  it('takes the dark-fill focus ring only when pressed', () => {
    const { rerender } = render(
      <ToggleChip pressed onClick={() => {}}>
        Water
      </ToggleChip>,
    )
    const pressed = screen.getByRole('button', { name: 'Water' })
    expect(pressed.className).toMatch(/bg-emerald/)
    expect(pressed.className).toMatch(/focus-visible:ring-paper/)
    expect(pressed.className).toMatch(/focus-visible:ring-offset-emerald/)

    rerender(
      <ToggleChip pressed={false} onClick={() => {}}>
        Water
      </ToggleChip>,
    )
    const idle = screen.getByRole('button', { name: 'Water' })
    expect(idle.className).toMatch(/focus-visible:ring-emerald/)
    expect(idle.className).not.toMatch(/ring-paper/)
  })

  it('hides an emoji icon from the accessible name', () => {
    render(
      <ToggleChip pressed={false} onClick={() => {}} icon="💧">
        Water
      </ToggleChip>,
    )
    expect(screen.getByRole('button', { name: 'Water' })).toBeInTheDocument()
  })

  it('sits an avatar nearer the edge than an icon', () => {
    render(
      <ToggleChip pressed={false} onClick={() => {}} avatar={<img alt="" src="/rosie.jpg" />}>
        Rosie
      </ToggleChip>,
    )
    expect(screen.getByRole('button', { name: 'Rosie' }).className).toMatch(/gap-1\.5 pl-1/)
  })

  it('reads as a switch when it is a single on/off setting', () => {
    render(
      <ToggleChip role="switch" pressed onClick={() => {}}>
        Pet-safe only
      </ToggleChip>,
    )
    const chip = screen.getByRole('switch', { name: 'Pet-safe only' })
    expect(chip).toHaveAttribute('aria-checked', 'true')
    expect(chip).not.toHaveAttribute('aria-pressed')
  })
})
