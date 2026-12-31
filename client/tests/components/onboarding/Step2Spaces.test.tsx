import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Space } from '../../../src/types/space'

const { archiveSpace, createSpace, onComplete, presets, refetchPresets, refetchSpaces, savedPresets, spaces } =
  vi.hoisted(() => {
    const savedPresets = [
      { name: 'Living Room', icon: 'couch', category: 'indoor', open_to_rain: true },
      { name: 'Kitchen', icon: 'kitchen', category: 'indoor', open_to_rain: true },
      { name: 'Greenhouse', icon: 'greenhouse', category: 'outdoor', open_to_rain: false },
    ]
    return {
      archiveSpace: vi.fn(),
      createSpace: vi.fn(),
      onComplete: vi.fn(),
      refetchPresets: vi.fn(),
      refetchSpaces: vi.fn(),
      savedPresets,
      presets: { current: savedPresets as typeof savedPresets | undefined, isError: false },
      spaces: { current: [] as Space[] | undefined, isError: false },
    }
  })

vi.mock('../../../src/hooks/useSpaces', () => ({
  useSpaces: () => ({ data: spaces.current, isError: spaces.isError, refetch: refetchSpaces }),
  useSpacePresets: () => ({ data: presets.current, isError: presets.isError, refetch: refetchPresets }),
  useArchiveSpace: () => ({ mutateAsync: archiveSpace }),
  useUnarchiveSpace: () => ({ mutateAsync: vi.fn() }),
  useCreateSpace: () => ({ mutateAsync: createSpace }),
  useDeleteSpace: () => ({ mutate: vi.fn() }),
}))

vi.mock('../../../src/context/ToastContext', () => ({
  useToast: () => ({ error: vi.fn(), success: vi.fn() }),
}))

import Step2Spaces from '../../../src/components/onboarding/Step2Spaces'

function buildSpace(overrides: Partial<Space>): Space {
  return {
    id: 1,
    name: 'Living Room',
    icon: 'couch',
    category: 'indoor',
    light_level: 'medium',
    temperature_level: 'average',
    humidity_level: 'average',
    open_to_rain: true,
    archived_at: null,
    plants_count: 0,
    created_at: '2026-12-01T00:00:00Z',
    ...overrides,
  }
}

describe('Step2Spaces', () => {
  beforeEach(() => {
    archiveSpace.mockReset().mockImplementation((id: number) => Promise.resolve({ id }))
    createSpace.mockReset().mockImplementation((data: Partial<Space>) => Promise.resolve(data))
    onComplete.mockReset()
    refetchPresets.mockReset()
    refetchSpaces.mockReset()
    presets.current = savedPresets
    presets.isError = false
    spaces.isError = false
  })

  it('keeps a space that holds plants selected and says why', async () => {
    spaces.current = [buildSpace({ id: 1, name: 'Living Room', plants_count: 2 })]
    render(<Step2Spaces onBack={vi.fn()} onComplete={onComplete} />)

    const livingRoom = screen.getByRole('checkbox', { name: /Living Room/ })
    fireEvent.click(livingRoom)

    expect(livingRoom).toHaveAttribute('aria-checked', 'true')
    expect(livingRoom).toHaveAccessibleDescription(/have plants in them/)

    fireEvent.click(screen.getByRole('button', { name: /Continue/ }))
    await waitFor(() => expect(onComplete).toHaveBeenCalled())
    expect(archiveSpace).not.toHaveBeenCalled()
  })

  it('still archives an empty space the user unselects', async () => {
    spaces.current = [
      buildSpace({ id: 1, name: 'Living Room', plants_count: 1 }),
      buildSpace({ id: 2, name: 'Kitchen', icon: 'kitchen', plants_count: 0 }),
    ]
    render(<Step2Spaces onBack={vi.fn()} onComplete={onComplete} />)

    const kitchen = screen.getByRole('checkbox', { name: /Kitchen/ })
    fireEvent.click(kitchen)
    expect(kitchen).toHaveAttribute('aria-checked', 'false')

    fireEvent.click(screen.getByRole('button', { name: /Continue/ }))
    await waitFor(() => expect(archiveSpace).toHaveBeenCalledWith(2))
  })

  it("saves a preset with the preset's open to rain value", async () => {
    spaces.current = []
    render(<Step2Spaces onBack={vi.fn()} onComplete={onComplete} />)

    fireEvent.click(screen.getByRole('checkbox', { name: /Greenhouse/ }))
    fireEvent.click(screen.getByRole('button', { name: /Continue/ }))

    await waitFor(() =>
      expect(createSpace).toHaveBeenCalledWith(expect.objectContaining({ name: 'Greenhouse', open_to_rain: false })),
    )
  })

  it('saves a custom space with the value its form showed', async () => {
    spaces.current = []
    render(<Step2Spaces onBack={vi.fn()} onComplete={onComplete} />)

    fireEvent.click(screen.getByText('+ Name a space of your own'))
    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'Porch' } })
    fireEvent.click(screen.getByRole('radio', { name: 'Outdoor' }))
    fireEvent.click(screen.getByRole('switch', { name: 'Open to rain' }))
    fireEvent.click(screen.getByRole('button', { name: 'Add space' }))
    expect(await screen.findByRole('checkbox', { name: /Porch/ })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Continue/ }))

    await waitFor(() =>
      expect(createSpace).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'Porch', category: 'outdoor', open_to_rain: false }),
      ),
    )
  })

  it('lets the custom form win over the preset of the same name', async () => {
    spaces.current = []
    render(<Step2Spaces onBack={vi.fn()} onComplete={onComplete} />)

    fireEvent.click(screen.getByText('+ Name a space of your own'))
    const dialog = within(await screen.findByRole('dialog'))
    fireEvent.click(dialog.getByText('Greenhouse'))
    fireEvent.click(dialog.getByRole('switch', { name: 'Open to rain' }))
    fireEvent.click(dialog.getByRole('button', { name: 'Add space' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: /Continue/ }))

    await waitFor(() =>
      expect(createSpace).toHaveBeenCalledWith(expect.objectContaining({ name: 'Greenhouse', open_to_rain: true })),
    )
  })

  it('refuses a custom name that an unselected space already has', async () => {
    spaces.current = [buildSpace({ id: 1, name: 'Porch' })]
    render(<Step2Spaces onBack={vi.fn()} onComplete={onComplete} />)
    fireEvent.click(screen.getByRole('checkbox', { name: /Porch/ }))

    fireEvent.click(screen.getByText('+ Name a space of your own'))
    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'Porch' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add space' }))

    expect(await screen.findByText(/"Porch" is already in your list/)).toBeInTheDocument()
  })

  it('offers nothing to pick until the saved spaces have arrived', () => {
    spaces.current = undefined
    const { rerender } = render(<Step2Spaces onBack={vi.fn()} onComplete={onComplete} />)
    expect(screen.getByText('Loading spaces…')).toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Name a space of your own/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Continue/ })).toBeDisabled()

    spaces.current = [buildSpace({ id: 2, name: 'Kitchen', icon: 'kitchen' })]
    rerender(<Step2Spaces onBack={vi.fn()} onComplete={onComplete} />)
    expect(screen.getByRole('checkbox', { name: /Kitchen/ })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('checkbox', { name: /Living Room/ })).toHaveAttribute('aria-checked', 'false')
  })

  it('offers a retry, and still nothing to pick, when the saved spaces fail to load', () => {
    spaces.current = undefined
    spaces.isError = true
    render(<Step2Spaces onBack={vi.fn()} onComplete={onComplete} />)

    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't load your spaces.")
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(refetchSpaces).toHaveBeenCalledOnce()
    expect(refetchPresets).not.toHaveBeenCalled()
  })

  it('waits for the starter spaces too, and retries them when they fail', () => {
    spaces.current = [buildSpace({ id: 2, name: 'Kitchen', icon: 'kitchen' })]
    presets.current = undefined
    const { rerender } = render(<Step2Spaces onBack={vi.fn()} onComplete={onComplete} />)
    expect(screen.getByText('Loading spaces…')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Continue/ })).toBeDisabled()

    presets.isError = true
    rerender(<Step2Spaces onBack={vi.fn()} onComplete={onComplete} />)
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(refetchPresets).toHaveBeenCalledOnce()
    expect(refetchSpaces).not.toHaveBeenCalled()
  })

  it('keeps the tiles and what was picked when a later refetch fails', () => {
    spaces.current = []
    const { rerender } = render(<Step2Spaces onBack={vi.fn()} onComplete={onComplete} />)
    fireEvent.click(screen.getByRole('checkbox', { name: /Living Room/ }))

    spaces.isError = true
    rerender(<Step2Spaces onBack={vi.fn()} onComplete={onComplete} />)
    expect(screen.getByRole('checkbox', { name: /Living Room/ })).toHaveAttribute('aria-checked', 'true')
  })

  it('shows no reason line when no space holds plants', () => {
    spaces.current = [buildSpace({ id: 1, name: 'Living Room', plants_count: 0 })]
    render(<Step2Spaces onBack={vi.fn()} onComplete={onComplete} />)

    expect(screen.queryByText(/have plants in them/)).not.toBeInTheDocument()
  })
})
