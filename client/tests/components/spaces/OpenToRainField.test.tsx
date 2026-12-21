import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import OpenToRainField from '../../../src/components/spaces/OpenToRainField'

describe('OpenToRainField', () => {
  it('reports the new position, with its caption as the description', () => {
    const onChange = vi.fn()
    render(<OpenToRainField category="outdoor" checked onChange={onChange} />)

    const rainSwitch = screen.getByRole('switch', { name: 'Open to rain' })
    expect(rainSwitch).toHaveAccessibleDescription(/Turn off for a greenhouse or a covered spot/)
    fireEvent.click(rainSwitch)

    expect(onChange).toHaveBeenCalledWith(false)
  })

  it('leaves when the space becomes indoor', async () => {
    const { rerender } = render(<OpenToRainField category="outdoor" checked onChange={vi.fn()} />)

    rerender(<OpenToRainField category="indoor" checked onChange={vi.fn()} />)

    await waitFor(() => expect(screen.queryByRole('switch')).not.toBeInTheDocument())
  })
})
