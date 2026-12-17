import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook } from '@testing-library/react'
import type { MouseEvent, ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const navigate = vi.fn()
vi.mock('react-router-dom', () => ({ useNavigate: () => navigate }))

import { queryKeys } from '../../src/api/queryKeys'
import { useOpenWhenReady } from '../../src/hooks/useOpenWhenReady'

// The hook reads only the button, modifier keys and preventDefault, so a
// partial event stands in for React's full synthetic one.
function click(overrides: Partial<MouseEvent<HTMLAnchorElement>> = {}) {
  return {
    button: 0,
    metaKey: false,
    ctrlKey: false,
    shiftKey: false,
    altKey: false,
    preventDefault: vi.fn(),
    ...overrides,
  } as unknown as MouseEvent<HTMLAnchorElement>
}

function renderWith(queryFn: () => Promise<unknown>) {
  const queryClient = new QueryClient()
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  return renderHook(
    () => useOpenWhenReady({ queryKey: queryKeys.species.detail(1), queryFn }, '/encyclopedia/species/1'),
    {
      wrapper,
    },
  )
}

describe('useOpenWhenReady', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    navigate.mockReset()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('navigates once the data is in', async () => {
    const { result } = renderWith(async () => ({ id: 1 }))
    const event = click()

    result.current(event)
    expect(event.preventDefault).toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(0)

    expect(navigate).toHaveBeenCalledWith('/encyclopedia/species/1')
  })

  it('stops waiting at 400ms and navigates to the skeleton', async () => {
    const { result } = renderWith(() => new Promise(() => {}))

    result.current(click())
    await vi.advanceTimersByTimeAsync(399)
    expect(navigate).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)

    expect(navigate).toHaveBeenCalledWith('/encyclopedia/species/1')
  })

  it('still navigates when the fetch fails', async () => {
    const { result } = renderWith(async () => {
      throw new Error('down')
    })

    result.current(click())
    await vi.advanceTimersByTimeAsync(0)

    expect(navigate).toHaveBeenCalledWith('/encyclopedia/species/1')
  })

  it.each([
    ['a cmd-click', { metaKey: true }],
    ['a ctrl-click', { ctrlKey: true }],
    ['a middle click', { button: 1 }],
  ])('leaves %s to the browser', (_label, overrides) => {
    const { result } = renderWith(async () => ({ id: 1 }))
    const event = click(overrides)

    result.current(event)

    expect(event.preventDefault).not.toHaveBeenCalled()
    expect(navigate).not.toHaveBeenCalled()
  })
})
