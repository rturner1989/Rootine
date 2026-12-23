import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import MainMenu from '../../../src/components/topBar/MainMenu'

const { signOut } = vi.hoisted(() => ({ signOut: vi.fn() }))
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
  it('lists the pages, then Log out', async () => {
    await openMenuAt('/')

    const items = screen.getAllByRole('menuitem')
    expect(items.map((item) => item.textContent)).toEqual(['Home', 'House', 'Find a plant', 'Me', 'Log out'])
  })

  it.each([
    ['/', ['Home']],
    ['/house', ['House']],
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

  it('signs out from Log out', async () => {
    await openMenuAt('/')
    await userEvent.click(screen.getByRole('menuitem', { name: 'Log out' }))

    expect(signOut).toHaveBeenCalledOnce()
  })
})
