import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import ToggleChip from '../../../src/components/ui/ToggleChip'

const css = readFileSync(resolve(__dirname, '../../../src/globals.css'), 'utf8')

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

  it('is the small paper button, so its look follows what it announces', () => {
    render(
      <ToggleChip pressed onClick={() => {}}>
        Water
      </ToggleChip>,
    )
    expect(screen.getByRole('button', { name: 'Water' })).toHaveClass('action-paper', 'h-7')

    const paper = css.split('@utility action-paper {')[1]?.split('\n}\n')[0] ?? ''
    const switchedOn = paper.match(/&:is\(([^)]*)\) \{([^}]*)\}/)
    expect(switchedOn?.[1]).toContain('[aria-pressed="true"]')
    expect(switchedOn?.[1]).toContain('[aria-checked="true"]')
    expect(switchedOn?.[2]).toContain('var(--color-mint)')
    expect(switchedOn?.[2]).toContain('inset 0 0 0 1px var(--color-emerald)')

    const switchedOnHover = paper.match(/\[data-on\]\):hover:not\([^{]*\{([^}]*)\}/)
    expect(switchedOnHover?.[1]).toContain('inset 0 0 0 1px var(--color-emerald)')
  })

  it('hides an emoji icon from the accessible name', () => {
    render(
      <ToggleChip pressed={false} onClick={() => {}} icon="💧">
        Water
      </ToggleChip>,
    )
    expect(screen.getByRole('button', { name: 'Water' })).toBeInTheDocument()
  })

  it('sits a round picture nearer the edge, beside the name', () => {
    render(
      <ToggleChip pressed={false} onClick={() => {}} avatar={<img alt="" src="/rosie.jpg" />}>
        Rosie
      </ToggleChip>,
    )
    expect(screen.getByRole('button', { name: 'Rosie' }).firstElementChild).toHaveClass('-ml-2.5')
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
