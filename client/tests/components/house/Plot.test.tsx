import { fireEvent, render, screen } from '@testing-library/react'
import { createRef } from 'react'
import { describe, expect, it, vi } from 'vitest'
import Plot from '../../../src/components/house/Plot'

function renderPlot() {
  const props = {
    buttonRef: createRef<HTMLButtonElement>(),
    onElement: vi.fn(),
    onHover: vi.fn(),
    onFocus: vi.fn(),
    onChoose: vi.fn(),
  }
  const view = render(<Plot {...props} />)
  return { ...view, props }
}

describe('Plot', () => {
  it('is an Add a space button that hands its wrapper to the house', () => {
    const { props, container, unmount } = renderPlot()
    const button = screen.getByRole('button', { name: 'Add a space' })
    expect(props.buttonRef.current).toBe(button)
    expect(props.onElement).toHaveBeenCalledWith(container.firstElementChild)

    fireEvent.click(button)
    expect(props.onChoose).toHaveBeenCalled()

    unmount()
    expect(props.onElement).toHaveBeenLastCalledWith(null)
  })

  it('lights the outline while pointed at or focused', () => {
    const { props } = renderPlot()
    const button = screen.getByRole('button', { name: 'Add a space' })

    fireEvent.pointerEnter(button)
    expect(props.onHover).toHaveBeenLastCalledWith(true)
    fireEvent.pointerLeave(button)
    expect(props.onHover).toHaveBeenLastCalledWith(false)

    fireEvent.focus(button)
    expect(props.onHover).toHaveBeenLastCalledWith(true)
    expect(props.onFocus).toHaveBeenCalled()
    fireEvent.blur(button)
    expect(props.onHover).toHaveBeenLastCalledWith(false)
  })
})
