import { act, render, screen, waitFor } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { type Visit, VisitProvider } from '../../src/context/VisitContext'
import { useHouseRetry } from '../../src/hooks/useHouseRetry'
import { useVisit } from '../../src/hooks/useVisit'
import type { HouseFailure } from '../../src/utils/home/view'

const { toast } = vi.hoisted(() => ({ toast: { error: vi.fn((..._args: unknown[]) => 7), dismiss: vi.fn() } }))
vi.mock('../../src/context/ToastContext', () => ({ useToast: () => toast }))

// Each try waits until the test answers it.
let answers: ((failure: HouseFailure | null) => void)[] = []
const load = vi.fn(() => new Promise<HouseFailure | null>((resolve) => answers.push(resolve)))
let visit: Visit

function Home() {
  useHouseRetry(load)
  return <p>Home page</p>
}

function Watcher() {
  visit = useVisit()
  return null
}

function setUp(address = '/') {
  const router = createMemoryRouter(
    [
      { path: '/', element: <Home /> },
      { path: '/me', element: <p>Me page</p> },
    ],
    { initialEntries: [address] },
  )
  render(
    <VisitProvider>
      <Watcher />
      <RouterProvider router={router} />
    </VisitProvider>,
  )
  return router
}

const tryAgain = () => act(() => visit.tryHouse())
const answer = (failure: HouseFailure | null) => act(async () => answers.shift()?.(failure))

describe('useHouseRetry', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    answers = []
  })

  it('asks for nothing until someone tries', () => {
    setUp()
    act(() => visit.failHouse('lost'))

    expect(load).not.toHaveBeenCalled()
  })

  it('clears the failure once it works, and the ask for the list with it, keeping the rest of the address', async () => {
    const router = setUp('/?view=simple&plant_id=3')
    act(() => visit.failHouse('not-loaded'))
    tryAgain()
    await answer(null)

    expect(visit.houseFailure).toBeNull()
    await waitFor(() => expect(router.state.location.search).toBe('?plant_id=3'))
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('says so when there is still no 3D, with the newest reason kept', async () => {
    setUp()
    act(() => visit.failHouse('lost'))
    tryAgain()
    await answer('no-3d')

    expect([visit.houseFailure, visit.isTryingHouse]).toEqual(['no-3d', false])
    expect(toast.error).toHaveBeenCalledWith("The house still can't be drawn here.")
  })

  it('offers a reload when the code still would not load, and takes that back on the next try', async () => {
    setUp()
    act(() => visit.failHouse('not-loaded'))
    tryAgain()
    await answer('not-loaded')
    expect(toast.error).toHaveBeenCalledWith('The house still would not load.', {
      action: { label: 'Reload', onClick: expect.any(Function) },
    })
    expect(toast.dismiss).not.toHaveBeenCalled()

    tryAgain()
    expect(toast.dismiss).toHaveBeenCalledWith(7)
  })

  it('drops an answer that comes after Home has gone, and asks again on coming back', async () => {
    const router = setUp()
    act(() => visit.failHouse('lost'))
    tryAgain()
    await act(() => router.navigate('/me'))
    await answer('no-3d')
    expect(toast.error).not.toHaveBeenCalled()
    expect(visit.houseFailure).toBe('lost')

    await act(() => router.navigate('/'))
    expect(screen.getByText('Home page')).toBeInTheDocument()
    expect(load).toHaveBeenCalledTimes(2)
  })
})
