import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import TopBar from '../../src/components/TopBar'
import { VisitProvider } from '../../src/context/VisitContext'

const { openSearch } = vi.hoisted(() => ({ openSearch: vi.fn() }))
vi.mock('../../src/hooks/useSearchDialog', () => ({ useSearchDialog: () => ({ open: openSearch }) }))
const { useWeather } = vi.hoisted(() => ({ useWeather: vi.fn() }))
vi.mock('../../src/hooks/useWeather', () => ({ useWeather }))
const { useShowsWeather } = vi.hoisted(() => ({ useShowsWeather: vi.fn() }))
vi.mock('../../src/hooks/useShowsWeather', () => ({ useShowsWeather }))
vi.mock('../../src/hooks/useAuth', () => ({ useAuth: () => ({ user: { home_view: 'house' } }) }))
vi.mock('../../src/hooks/useProfile', () => ({ useUpdateProfile: () => ({ mutateAsync: vi.fn() }) }))
vi.mock('../../src/context/ToastContext', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }))
vi.mock('../../src/hooks/useSignOut', () => ({ useSignOut: () => vi.fn() }))
vi.mock('../../src/hooks/useNotificationsContext', () => ({ useNotificationsContext: () => ({ openDrawer: vi.fn() }) }))
vi.mock('../../src/hooks/useNotifications', () => ({
  useNotifications: () => ({ data: { unread_count: 3 }, isError: false }),
}))

beforeEach(() => {
  useWeather.mockReset().mockReturnValue({ today: null })
  useShowsWeather.mockReset().mockReturnValue(true)
})

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <VisitProvider>
        <TopBar />
      </VisitProvider>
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

  it('opens search from its button, which names its shortcut', async () => {
    renderAt('/')
    const button = screen.getByRole('button', { name: 'Search plants, rooms, species…' })
    expect(button).toHaveAttribute('aria-keyshortcuts', expect.stringMatching(/^(Meta|Control)\+K$/))

    await userEvent.click(button)
    expect(openSearch).toHaveBeenCalledOnce()
  })

  it.each([true, false])('asks for the weather only where it shows: %s', (isShown) => {
    useShowsWeather.mockReturnValue(isShown)
    renderAt('/')
    expect(useWeather.mock.calls.length > 0).toBe(isShown)
  })

  it('marks Journal as current on the journal only', () => {
    renderAt('/journal')
    expect(screen.getByRole('link', { name: 'Journal' })).toHaveAttribute('aria-current', 'page')
  })

  it.each(['/', '/me', '/plants/1'])('leaves Journal unmarked on %s', (path) => {
    renderAt(path)
    expect(screen.getByRole('link', { name: 'Journal' })).not.toHaveAttribute('aria-current')
  })
})
