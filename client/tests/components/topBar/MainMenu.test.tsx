import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import MainMenu from '../../../src/components/topBar/MainMenu'
import VisitContext, { type Visit } from '../../../src/context/VisitContext'

const { signOut, account, trouble, tryHouse, canDrawHouse, updateProfile, toastSuccess, toastError } = vi.hoisted(
  () => ({
    trouble: { houseFailure: null as string | null },
    tryHouse: vi.fn(),
    canDrawHouse: vi.fn(),
    signOut: vi.fn(),
    account: { home_view: 'house' },
    updateProfile: vi.fn(),
    toastSuccess: vi.fn(),
    toastError: vi.fn(),
  }),
)
vi.mock('../../../src/hooks/useAuth', () => ({ useAuth: () => ({ user: account }) }))
vi.mock('../../../src/hooks/useProfile', () => ({ useUpdateProfile: () => ({ mutateAsync: updateProfile }) }))
vi.mock('../../../src/context/ToastContext', () => ({
  useToast: () => ({ success: toastSuccess, error: toastError }),
}))
vi.mock('../../../src/utils/house/canDraw', () => ({ canDrawHouse }))
vi.mock('../../../src/hooks/useSignOut', () => ({ useSignOut: () => signOut }))

async function openMenuAt(path: string) {
  const router = createMemoryRouter([{ path: '*', element: <MainMenu /> }], { initialEntries: [path] })
  render(
    <VisitContext.Provider value={{ ...trouble, tryHouse } as unknown as Visit}>
      <RouterProvider router={router} />
    </VisitContext.Provider>,
  )
  await userEvent.click(screen.getByRole('button', { name: 'Menu' }))
  return router
}

describe('MainMenu', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    account.home_view = 'house'
    trouble.houseFailure = null
    canDrawHouse.mockReturnValue(true)
    updateProfile.mockResolvedValue({})
  })

  it('lists the pages, then Log out', async () => {
    await openMenuAt('/')

    const items = screen.getAllByRole('menuitem')
    expect(items.map((item) => item.textContent)).toEqual([
      'Home',
      'Find a plant',
      'Me',
      'Switch to simple view',
      'Log out',
    ])
  })

  it.each([
    ['/', ['Home']],
    ['/encyclopedia', ['Find a plant']],
    ['/encyclopedia/species/3', ['Find a plant']],
    ['/me', ['Me']],
    ['/spaces/2', ['Home']],
    ['/plants/1/summary', ['Home']],
    ['/plants/1', []],
    ['/spaces/2/plants/1', []],
    ['/journal', []],
  ])('on %s the current page is %j', async (path, expected) => {
    await openMenuAt(path)

    const current = screen.getAllByRole('menuitem').filter((item) => item.getAttribute('aria-current') === 'page')
    expect(current.map((item) => item.textContent)).toEqual(expected)
  })

  it.each([
    ['house', 'simple', 'Saved. Home will open as the simple view.'],
    ['simple', 'house', 'Saved. Home will open as the house.'],
  ])('from the %s view, saves the %s view and says what that did', async (saved, other, message) => {
    account.home_view = saved
    await openMenuAt('/')
    await userEvent.click(screen.getByRole('menuitem', { name: `Switch to ${other} view` }))

    expect(updateProfile).toHaveBeenCalledWith({ home_view: other })
    expect(toastSuccess).toHaveBeenCalledWith(message)
    expect(screen.getByRole('button', { name: 'Menu' })).toHaveFocus()
  })

  it.each([
    ['has failed this visit', 'lost', true],
    ['cannot be drawn in this browser', null, false],
  ])('promises no house where it %s', async (_why, failure, canDraw) => {
    account.home_view = 'simple'
    trouble.houseFailure = failure
    canDrawHouse.mockReturnValue(canDraw)
    await openMenuAt('/')
    await userEvent.click(screen.getByRole('menuitem', { name: 'Switch to house view' }))

    expect(toastSuccess).toHaveBeenCalledWith('Saved. The house will open when it can be drawn.')
  })

  it.each([
    ['simple', 'house', '/spaces/2?view=simple&other=1'],
    ['house', 'simple', '/spaces/2?view=simple&other=1'],
    ['simple', 'house', '/plants/3/summary?other=1'],
    ['house', 'simple', '/plants/3/summary?other=1'],
  ])('from the %s view, starts the %s view fresh at %s: no list, room or plant', async (saved, other, path) => {
    account.home_view = saved
    const router = await openMenuAt(path)
    await userEvent.click(screen.getByRole('menuitem', { name: `Switch to ${other} view` }))

    expect(router.state.location.pathname + router.state.location.search).toBe('/?other=1')
  })

  it('keeps a room open until the Simple view is saved, and when it could not be', async () => {
    updateProfile.mockRejectedValueOnce(new Error('offline'))
    const router = await openMenuAt('/spaces/2')
    await userEvent.click(screen.getByRole('menuitem', { name: 'Switch to simple view' }))

    expect(toastError).toHaveBeenCalled()
    expect(router.state.location.pathname).toBe('/spaces/2')
  })

  it('stays on the page gone to while the Simple view was being saved', async () => {
    let save = () => {}
    updateProfile.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        save = resolve
      }),
    )
    const router = await openMenuAt('/spaces/2')
    await userEvent.click(screen.getByRole('menuitem', { name: 'Switch to simple view' }))
    await act(() => router.navigate('/journal?view=month'))
    await act(async () => save())

    expect(toastSuccess).toHaveBeenCalled()
    expect(router.state.location.pathname + router.state.location.search).toBe('/journal?view=month')
  })

  it('leaves the address of another page alone', async () => {
    account.home_view = 'simple'
    const router = await openMenuAt('/journal?view=month')
    await userEvent.click(screen.getByRole('menuitem', { name: 'Switch to house view' }))

    expect(router.state.location.search).toBe('?view=month')
  })

  it.each(['/', '/me'])('tries the house again from %s, on Home, under the switch', async (path) => {
    trouble.houseFailure = 'not-loaded'
    const router = await openMenuAt(path)
    const items = screen.getAllByRole('menuitem').map((item) => item.textContent)
    expect(items.slice(3)).toEqual(['Switch to simple view', 'Try the house again', 'Log out'])

    await userEvent.click(screen.getByRole('menuitem', { name: 'Try the house again' }))
    expect(tryHouse).toHaveBeenCalledOnce()
    expect(router.state.location.pathname).toBe('/')
  })

  it('tries the house again without leaving the room in the address', async () => {
    trouble.houseFailure = 'lost'
    const router = await openMenuAt('/spaces/2')
    await userEvent.click(screen.getByRole('menuitem', { name: 'Try the house again' }))

    expect(tryHouse).toHaveBeenCalledOnce()
    expect(router.state.location.pathname).toBe('/spaces/2')
  })

  it('has no house to try for someone who saved the simple view', async () => {
    account.home_view = 'simple'
    trouble.houseFailure = 'lost'
    await openMenuAt('/')

    expect(screen.queryByRole('menuitem', { name: 'Try the house again' })).not.toBeInTheDocument()
  })

  it('says so when the view could not be saved', async () => {
    updateProfile.mockRejectedValueOnce(new Error('offline'))
    await openMenuAt('/')
    await userEvent.click(screen.getByRole('menuitem', { name: 'Switch to simple view' }))

    expect(toastError).toHaveBeenCalledWith("Couldn't switch the view")
    expect(toastSuccess).not.toHaveBeenCalled()
  })

  it('signs out from Log out', async () => {
    await openMenuAt('/')
    await userEvent.click(screen.getByRole('menuitem', { name: 'Log out' }))

    expect(signOut).toHaveBeenCalledOnce()
  })
})
