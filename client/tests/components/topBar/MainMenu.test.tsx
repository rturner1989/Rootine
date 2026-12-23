import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import MainMenu from '../../../src/components/topBar/MainMenu'

const { signOut, account, updateProfile, toastSuccess, toastError } = vi.hoisted(() => ({
  signOut: vi.fn(),
  account: { home_view: 'house' },
  updateProfile: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}))
vi.mock('../../../src/hooks/useAuth', () => ({ useAuth: () => ({ user: account }) }))
vi.mock('../../../src/hooks/useProfile', () => ({ useUpdateProfile: () => ({ mutateAsync: updateProfile }) }))
vi.mock('../../../src/context/ToastContext', () => ({
  useToast: () => ({ success: toastSuccess, error: toastError }),
}))
vi.mock('../../../src/hooks/useSignOut', () => ({ useSignOut: () => signOut }))

async function openMenuAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <MainMenu />
    </MemoryRouter>,
  )
  await userEvent.click(screen.getByRole('button', { name: 'Menu' }))
}

describe('MainMenu', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    account.home_view = 'house'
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
    ['/plants/1', []],
    ['/journal', []],
  ])('on %s the current page is %j', async (path, expected) => {
    await openMenuAt(path)

    const current = screen.getAllByRole('menuitem').filter((item) => item.getAttribute('aria-current') === 'page')
    expect(current.map((item) => item.textContent)).toEqual(expected)
  })

  it.each([
    ['house', 'simple', 'Saved. Home will open as the simple view.'],
    ['simple', 'house', "Saved. Home will open as the house once it's ready."],
  ])('from the %s view, saves the %s view and says what that did', async (saved, other, message) => {
    account.home_view = saved
    await openMenuAt('/')
    await userEvent.click(screen.getByRole('menuitem', { name: `Switch to ${other} view` }))

    expect(updateProfile).toHaveBeenCalledWith({ home_view: other })
    expect(toastSuccess).toHaveBeenCalledWith(message)
    expect(screen.getByRole('button', { name: 'Menu' })).toHaveFocus()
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
