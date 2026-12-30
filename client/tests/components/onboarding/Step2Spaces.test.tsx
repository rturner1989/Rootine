import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Space } from '../../../src/types/space'

const { archiveSpace, createSpace, onComplete, spaces } = vi.hoisted(() => ({
  archiveSpace: vi.fn(),
  createSpace: vi.fn(),
  onComplete: vi.fn(),
  spaces: { current: [] as Space[], isLoaded: true },
}))

vi.mock('../../../src/hooks/useSpaces', () => ({
  useSpaces: () => {
    if (!spaces.isLoaded) return { data: undefined, isSuccess: false }
    return { data: spaces.current, isSuccess: true }
  },
  useSpacePresets: () => ({
    data: [
      { name: 'Living Room', icon: 'couch', category: 'indoor', open_to_rain: true },
      { name: 'Kitchen', icon: 'kitchen', category: 'indoor', open_to_rain: true },
      { name: 'Greenhouse', icon: 'greenhouse', category: 'outdoor', open_to_rain: false },
    ],
    error: null,
    isSuccess: true,
  }),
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
    spaces.isLoaded = true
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

  it('keeps a space picked before the saved spaces arrive, beside the saved ones', () => {
    spaces.current = [buildSpace({ id: 2, name: 'Kitchen', icon: 'kitchen' })]
    spaces.isLoaded = false
    const { rerender } = render(<Step2Spaces onBack={vi.fn()} onComplete={onComplete} />)
    fireEvent.click(screen.getByRole('checkbox', { name: /Living Room/ }))

    spaces.isLoaded = true
    rerender(<Step2Spaces onBack={vi.fn()} onComplete={onComplete} />)

    expect(screen.getByRole('checkbox', { name: /Living Room/ })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('checkbox', { name: /Kitchen/ })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('checkbox', { name: /Greenhouse/ })).toHaveAttribute('aria-checked', 'false')
    expect(screen.getByRole('button', { name: /Continue/ })).toBeEnabled()
  })

  it('lists a space once when it was picked early and turns out to be saved', async () => {
    spaces.current = [buildSpace({ id: 1, name: 'Living Room' })]
    spaces.isLoaded = false
    const { rerender } = render(<Step2Spaces onBack={vi.fn()} onComplete={onComplete} />)
    fireEvent.click(screen.getByRole('checkbox', { name: /Living Room/ }))

    spaces.isLoaded = true
    rerender(<Step2Spaces onBack={vi.fn()} onComplete={onComplete} />)
    fireEvent.click(screen.getByRole('button', { name: /Continue/ }))

    await waitFor(() => expect(onComplete).toHaveBeenCalledWith([spaces.current[0]]))
    expect(createSpace).not.toHaveBeenCalled()
  })

  it('shows no reason line when no space holds plants', () => {
    spaces.current = [buildSpace({ id: 1, name: 'Living Room', plants_count: 0 })]
    render(<Step2Spaces onBack={vi.fn()} onComplete={onComplete} />)

    expect(screen.queryByText(/have plants in them/)).not.toBeInTheDocument()
  })
})
