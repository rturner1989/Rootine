import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import TopBar from '../../src/components/TopBar'

vi.mock('../../src/hooks/useSignOut', () => ({ useSignOut: () => vi.fn() }))
vi.mock('../../src/hooks/useNotificationsContext', () => ({ useNotificationsContext: () => ({ openDrawer: vi.fn() }) }))
vi.mock('../../src/hooks/useNotifications', () => ({
  useNotifications: () => ({ data: { unread_count: 3 }, isError: false }),
}))

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <TopBar />
    </MemoryRouter>,
  )
}

describe('TopBar', () => {
  it('holds the menu, the way home, Journal and the unread count', () => {
    renderAt('/')

    expect(screen.getByRole('button', { name: 'Menu' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /rootine/i })).toHaveAttribute('href', '/')
    expect(screen.getByRole('link', { name: 'Journal' })).toHaveAttribute('href', '/journal')
    expect(screen.getByRole('button', { name: 'Notifications (3 unread)' })).toBeInTheDocument()
  })

  it('marks Journal as current on the journal only', () => {
    renderAt('/journal')
    expect(screen.getByRole('link', { name: 'Journal' })).toHaveAttribute('aria-current', 'page')
  })

  it.each(['/', '/house', '/plants/1'])('leaves Journal unmarked on %s', (path) => {
    renderAt(path)
    expect(screen.getByRole('link', { name: 'Journal' })).not.toHaveAttribute('aria-current')
  })
})
