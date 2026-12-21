import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Space } from '../../../src/types/space'

const { archived, unarchive, useSpacesSpy, toastSuccess } = vi.hoisted(() => ({
  archived: { current: [] as Space[] },
  unarchive: vi.fn(),
  useSpacesSpy: vi.fn(),
  toastSuccess: vi.fn(),
}))

vi.mock('../../../src/hooks/useSpaces', () => ({
  useSpaces: (options: unknown) => {
    useSpacesSpy(options)
    return { data: archived.current }
  },
  useUnarchiveSpace: () => ({ mutate: unarchive, isPending: false, variables: undefined }),
}))

vi.mock('../../../src/context/ToastContext', () => ({
  useToast: () => ({ error: vi.fn(), success: toastSuccess }),
}))

import ArchivedSpaces from '../../../src/components/spaces/ArchivedSpaces'

function buildSpace(overrides: Partial<Space>): Space {
  return {
    id: 1,
    name: 'Kitchen',
    icon: 'kitchen',
    category: 'indoor',
    light_level: 'medium',
    temperature_level: 'average',
    humidity_level: 'average',
    open_to_rain: true,
    archived_at: '2026-12-01T00:00:00Z',
    plants_count: 0,
    created_at: '2026-11-01T00:00:00Z',
    ...overrides,
  }
}

describe('ArchivedSpaces', () => {
  beforeEach(() => {
    unarchive.mockReset()
    useSpacesSpy.mockReset()
    toastSuccess.mockReset()
  })

  it('reads the archived scope', () => {
    archived.current = []
    render(<ArchivedSpaces />)

    expect(useSpacesSpy).toHaveBeenCalledWith({ scope: 'archived' })
  })

  it('renders nothing when no space is archived', () => {
    archived.current = []
    const { container } = render(<ArchivedSpaces />)

    expect(container).toBeEmptyDOMElement()
  })

  it('shows a collapsed count that expands into the list', () => {
    archived.current = [buildSpace({ id: 1, name: 'Kitchen' }), buildSpace({ id: 2, name: 'Study', icon: 'study' })]
    render(<ArchivedSpaces />)

    const toggle = screen.getByRole('button', { name: /2 archived spaces/ })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('button', { name: 'Restore Kitchen' })).not.toBeInTheDocument()

    fireEvent.click(toggle)

    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('button', { name: 'Restore Kitchen' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Restore Study' })).toBeInTheDocument()
  })

  it('restores a space and confirms it', () => {
    archived.current = [buildSpace({ id: 7, name: 'Kitchen' })]
    unarchive.mockImplementation((_id: number, callbacks: { onSuccess: () => void }) => callbacks.onSuccess())
    render(<ArchivedSpaces />)

    fireEvent.click(screen.getByRole('button', { name: /1 archived space/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Restore Kitchen' }))

    expect(unarchive).toHaveBeenCalledWith(7, expect.any(Object))
    expect(toastSuccess).toHaveBeenCalledWith(expect.stringMatching(/Kitchen/))
  })
})
