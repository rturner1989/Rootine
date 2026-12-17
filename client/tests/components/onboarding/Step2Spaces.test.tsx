import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Space } from '../../../src/types/space'

const { archiveSpace, onComplete, spaces } = vi.hoisted(() => ({
  archiveSpace: vi.fn(),
  onComplete: vi.fn(),
  spaces: { current: [] as Space[] },
}))

vi.mock('../../../src/hooks/useSpaces', () => ({
  useSpaces: () => ({ data: spaces.current, isSuccess: true }),
  useSpacePresets: () => ({
    data: [
      { name: 'Living Room', icon: 'couch', category: 'indoor' },
      { name: 'Kitchen', icon: 'kitchen', category: 'indoor' },
    ],
    error: null,
    isSuccess: true,
  }),
  useArchiveSpace: () => ({ mutateAsync: archiveSpace }),
  useUnarchiveSpace: () => ({ mutateAsync: vi.fn() }),
  useCreateSpace: () => ({ mutateAsync: vi.fn() }),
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
    archived_at: null,
    plants_count: 0,
    created_at: '2026-12-01T00:00:00Z',
    ...overrides,
  }
}

describe('Step2Spaces', () => {
  beforeEach(() => {
    archiveSpace.mockReset().mockImplementation((id: number) => Promise.resolve({ id }))
    onComplete.mockReset()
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

  it('shows no reason line when no space holds plants', () => {
    spaces.current = [buildSpace({ id: 1, name: 'Living Room', plants_count: 0 })]
    render(<Step2Spaces onBack={vi.fn()} onComplete={onComplete} />)

    expect(screen.queryByText(/have plants in them/)).not.toBeInTheDocument()
  })
})
