import { fireEvent, render, screen } from '@testing-library/react'
import { useRef } from 'react'
import { describe, expect, it } from 'vitest'
import useFocusTrap from '../../src/hooks/useFocusTrap'

function Trap({ active = true, containerTabIndex }: { active?: boolean; containerTabIndex?: number }) {
  const ref = useRef<HTMLDivElement>(null)
  useFocusTrap(ref, active)
  return (
    <div ref={ref} tabIndex={containerTabIndex}>
      <p tabIndex={-1}>Opening text</p>
      <button type="button">First</button>
      <button type="button">Middle</button>
      <p tabIndex={-1}>Later text</p>
      <button type="button">Last</button>
    </div>
  )
}

describe('useFocusTrap', () => {
  it('wraps Tab from the last focusable back to the first', () => {
    render(<Trap />)
    screen.getByRole('button', { name: 'Last' }).focus()
    fireEvent.keyDown(document, { key: 'Tab' })
    expect(screen.getByRole('button', { name: 'First' })).toHaveFocus()
  })

  it('wraps Shift+Tab from the first focusable to the last', () => {
    render(<Trap />)
    screen.getByRole('button', { name: 'First' }).focus()
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true })
    expect(screen.getByRole('button', { name: 'Last' })).toHaveFocus()
  })

  it('does not wrap when focus is on an interior element', () => {
    render(<Trap />)
    const middle = screen.getByRole('button', { name: 'Middle' })
    middle.focus()
    fireEvent.keyDown(document, { key: 'Tab' })
    expect(middle).toHaveFocus()
  })

  it('skips a control Tab cannot reach when it looks for the last one', () => {
    render(<Trap />)
    const last = screen.getByRole('button', { name: 'Last' })
    last.insertAdjacentHTML('afterend', '<button type="button" tabindex="-1">Option</button>')
    last.focus()
    fireEvent.keyDown(document, { key: 'Tab' })
    expect(screen.getByRole('button', { name: 'First' })).toHaveFocus()
  })

  it('does nothing when inactive', () => {
    render(<Trap active={false} />)
    const last = screen.getByRole('button', { name: 'Last' })
    last.focus()
    fireEvent.keyDown(document, { key: 'Tab' })
    expect(last).toHaveFocus()
  })

  it('keeps Shift+Tab inside when focus sits on text before the first control', () => {
    render(<Trap />)
    screen.getByText('Opening text').focus()
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true })
    expect(screen.getByRole('button', { name: 'Last' })).toHaveFocus()
  })

  it('lets Shift+Tab step back normally from text that follows a control', () => {
    render(<Trap />)
    const text = screen.getByText('Later text')
    text.focus()
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true })
    expect(text).toHaveFocus()
  })

  it('leaves focus alone when it is in a surface opened on top', () => {
    render(
      <>
        <Trap />
        <button type="button">Upper surface</button>
      </>,
    )
    const upper = screen.getByRole('button', { name: 'Upper surface' })
    upper.focus()
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true })
    expect(upper).toHaveFocus()
  })

  it('treats focus on the container itself as before the first (Shift+Tab → last)', () => {
    render(<Trap containerTabIndex={-1} />)
    const container = screen.getByRole('button', { name: 'First' }).parentElement
    if (!container) throw new Error('Expected a parent element')
    container.focus()
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true })
    expect(screen.getByRole('button', { name: 'Last' })).toHaveFocus()
  })
})
