import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'

vi.mock('../../../src/hooks/useQuickCare', () => ({ useQuickCare: () => vi.fn() }))
vi.mock('../../../src/hooks/usePhotoPicker', () => ({ usePhotoPicker: () => ({ openPicker: vi.fn() }) }))
vi.mock('../../../src/hooks/useMediaQuery', () => ({ useMediaQuery: () => true }))
vi.mock('../../../src/components/ui/RadialWheel', () => ({
  default: ({ firstOpenSeen }: { firstOpenSeen?: boolean }) => <p>{firstOpenSeen ? 'quick reveal' : 'orbit'}</p>,
}))

import ActionWheel from '../../../src/components/plants/ActionWheel'

function renderWheel(open: boolean) {
  return <MemoryRouter>{<ActionWheel open={open} onOpenChange={vi.fn()} centered />}</MemoryRouter>
}

describe('ActionWheel', () => {
  it('orbits on the first open and quick-reveals after that', async () => {
    const { rerender } = render(renderWheel(true))
    expect(await screen.findByText('orbit')).toBeInTheDocument()

    rerender(renderWheel(false))
    rerender(renderWheel(true))
    expect(await screen.findByText('quick reveal')).toBeInTheDocument()
  })
})
