import { QueryClient, QueryClientProvider, queryOptions } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { queryKeys } from '../../src/api/queryKeys'
import { usePrefetchOnIntent } from '../../src/hooks/usePrefetchOnIntent'

let queryClient: QueryClient
const fetchPlant = vi.fn()

const plantQuery = queryOptions({ queryKey: queryKeys.plants.detail(7), queryFn: fetchPlant })

function Target() {
  return (
    <a href="/plants/7" {...usePrefetchOnIntent(plantQuery)}>
      Fern
    </a>
  )
}

function renderTarget(children: ReactNode = <Target />) {
  return render(<QueryClientProvider client={queryClient}>{children}</QueryClientProvider>)
}

function stubHover(canHover: boolean) {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query) => ({ matches: query === '(hover: none)' && !canHover, media: query }) as MediaQueryList,
  )
}

beforeEach(() => {
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 60_000 } } })
  fetchPlant.mockReset().mockResolvedValue({ id: 7 })
  stubHover(true)
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('usePrefetchOnIntent', () => {
  it('prefetches the query when a mouse pointer enters', async () => {
    renderTarget()

    fireEvent.pointerEnter(screen.getByText('Fern'), { pointerType: 'mouse' })

    await waitFor(() => expect(queryClient.getQueryData(queryKeys.plants.detail(7))).toEqual({ id: 7 }))
    expect(fetchPlant).toHaveBeenCalledTimes(1)
  })

  it('prefetches on keyboard focus', async () => {
    renderTarget()

    fireEvent.focus(screen.getByText('Fern'))

    await waitFor(() => expect(fetchPlant).toHaveBeenCalledTimes(1))
  })

  it('makes one request when hovered again while the first is in flight', async () => {
    renderTarget()
    const link = screen.getByText('Fern')

    fireEvent.pointerEnter(link, { pointerType: 'mouse' })
    fireEvent.pointerEnter(link, { pointerType: 'mouse' })
    fireEvent.focus(link)

    await waitFor(() => expect(queryClient.getQueryData(queryKeys.plants.detail(7))).toEqual({ id: 7 }))
    expect(fetchPlant).toHaveBeenCalledTimes(1)
  })

  it('skips while fresh data is cached', async () => {
    queryClient.setQueryData(queryKeys.plants.detail(7), { id: 7 })
    renderTarget()

    fireEvent.pointerEnter(screen.getByText('Fern'), { pointerType: 'mouse' })

    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(fetchPlant).not.toHaveBeenCalled()
  })

  it('skips touch pointers, where entering is part of the tap', async () => {
    renderTarget()

    fireEvent.pointerEnter(screen.getByText('Fern'), { pointerType: 'touch' })

    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(fetchPlant).not.toHaveBeenCalled()
  })

  it('skips focus on a device that cannot hover', async () => {
    stubHover(false)
    renderTarget()

    fireEvent.focus(screen.getByText('Fern'))

    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(fetchPlant).not.toHaveBeenCalled()
  })
})
