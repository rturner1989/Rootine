import type { Consumer } from '@rails/actioncable'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { type ReactNode, useState } from 'react'
import { MemoryRouter, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type * as CableModule from '../../src/api/cable'
import type * as ApiClientModule from '../../src/api/client'
import Sidebar from '../../src/components/Sidebar'
import { AuthProvider } from '../../src/context/AuthContext'
import { NotificationsProvider } from '../../src/context/NotificationsContext'
import { OrganiserProvider } from '../../src/context/OrganiserContext'
import { SearchProvider } from '../../src/context/SearchContext'
import { ToastProvider } from '../../src/context/ToastContext'
import { useRegisterSearchScope } from '../../src/hooks/useRegisterSearchScope'
import { useSearchState } from '../../src/hooks/useSearch'
import type { NotificationsResponse } from '../../src/types/notification'

vi.mock('../../src/api/client', (): typeof ApiClientModule => ({
  request: vi.fn().mockResolvedValue({
    unread_count: 0,
    week_count: 0,
    kind_counts: {},
    notifications: [],
  } satisfies NotificationsResponse),
  refreshAccessToken: vi.fn(),
  setAccessToken: vi.fn(),
  getAccessToken: vi.fn(() => null),
  setSessionExpiredHandler: vi.fn(),
}))

vi.mock('../../src/api/cable', (): typeof CableModule => ({
  cableConsumer: (): Consumer => ({
    subscriptions: { create: () => ({ unsubscribe: () => {} }) },
    disconnect: () => {},
  }),
  disconnectCable: () => {},
}))

let queryClient: QueryClient

function wrapper({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AuthProvider>
          <NotificationsProvider>
            <OrganiserProvider>
              <SearchProvider>
                <MemoryRouter>{children}</MemoryRouter>
              </SearchProvider>
            </OrganiserProvider>
          </NotificationsProvider>
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>
  )
}

// Pages register a search scope; without one the sidebar's search is a stub.
function SearchablePage() {
  useRegisterSearchScope({ placeholder: 'Search spaces…', hasFilterToClear: false, onClearAll: () => {} })
  return null
}

function QueryProbe() {
  const { query } = useSearchState()
  return <output aria-label="Query">{query}</output>
}

function NavigateButtons() {
  const navigate = useNavigate()
  return (
    <>
      <button type="button" onClick={() => navigate('/other')}>
        Go elsewhere
      </button>
      <button type="button" onClick={() => navigate(-1)}>
        Go back
      </button>
    </>
  )
}

function pressSearchShortcut() {
  fireEvent.keyDown(document, { key: 'k', metaKey: true, ctrlKey: true })
}

describe('Sidebar', () => {
  beforeEach(() => {
    localStorage.clear()
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 401 }))
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  describe('layout by width (CSS picks the body; jsdom sees both)', () => {
    it('renders one sidebar landmark', () => {
      render(<Sidebar />, { wrapper })
      expect(screen.getAllByRole('complementary', { name: 'Sidebar' })).toHaveLength(1)
    })

    it('shows the full body from 1200px and the rail below it when expanded', () => {
      render(<Sidebar />, { wrapper })
      const [fullNav, railNav] = screen.getAllByRole('navigation', { name: 'Primary' })
      expect(fullNav.parentElement).toHaveClass('hidden', 'desktop:flex')
      expect(railNav.parentElement).toHaveClass('flex', 'desktop:hidden')
    })

    it('drops the full body and keeps the rail at every width when collapsed', () => {
      render(<Sidebar collapsed />, { wrapper })
      const navs = screen.getAllByRole('navigation', { name: 'Primary' })
      expect(navs).toHaveLength(1)
      expect(navs[0].parentElement).not.toHaveClass('desktop:hidden')
      expect(screen.getByRole('complementary', { name: 'Sidebar' })).toHaveClass('w-16')
      expect(screen.getByRole('complementary', { name: 'Sidebar' })).not.toHaveClass('desktop:w-[260px]')
    })
  })

  describe('collapse toggle', () => {
    it('asks to collapse from the full body', () => {
      const onCollapsedChange = vi.fn()
      render(<Sidebar onCollapsedChange={onCollapsedChange} />, { wrapper })
      fireEvent.click(screen.getByRole('button', { name: 'Collapse sidebar' }))
      expect(onCollapsedChange).toHaveBeenCalledWith(true)
    })

    it('asks to expand from the rail, a control that only shows from 1200px', () => {
      const onCollapsedChange = vi.fn()
      render(<Sidebar collapsed onCollapsedChange={onCollapsedChange} />, { wrapper })
      const expand = screen.getByRole('button', { name: 'Expand sidebar' })
      expect(expand.parentElement).toHaveClass('hidden', 'desktop:flex')
      fireEvent.click(expand)
      expect(onCollapsedChange).toHaveBeenCalledWith(false)
    })
  })

  it('moves focus to the expand toggle after collapsing, and back once the expand settles', () => {
    function Harness() {
      const [collapsed, setCollapsed] = useState(false)
      return <Sidebar collapsed={collapsed} onCollapsedChange={setCollapsed} />
    }
    render(<Harness />, { wrapper })

    fireEvent.click(screen.getByRole('button', { name: 'Collapse sidebar' }))
    expect(screen.getByRole('button', { name: 'Expand sidebar' })).toHaveFocus()

    fireEvent.click(screen.getByRole('button', { name: 'Expand sidebar' }))
    const collapse = screen.getByRole('button', { name: 'Collapse sidebar' })
    expect(collapse).not.toHaveFocus()

    fireEvent.transitionEnd(screen.getByRole('complementary', { name: 'Sidebar' }), { propertyName: 'width' })
    expect(collapse).toHaveFocus()
  })

  it('still lands focus on the collapse toggle if the width transition never reports its end', async () => {
    function Harness() {
      const [collapsed, setCollapsed] = useState(true)
      return <Sidebar collapsed={collapsed} onCollapsedChange={setCollapsed} />
    }
    render(<Harness />, { wrapper })

    fireEvent.click(screen.getByRole('button', { name: 'Expand sidebar' }))

    await waitFor(() => expect(screen.getByRole('button', { name: 'Collapse sidebar' })).toHaveFocus())
  })

  describe('nav vocabulary (v2)', () => {
    it('renders all five v2 nav items in both bodies', () => {
      render(<Sidebar />, { wrapper })
      for (const nav of screen.getAllByRole('navigation', { name: 'Primary' })) {
        const labels = within(nav)
          .getAllByRole('link')
          .map((link) => link.getAttribute('aria-label') ?? link.textContent.trim())
        expect(labels).toEqual(['Today', 'House', 'Journal', 'Encyclopedia', 'Me'])
      }
    })

    it('points each nav item at the v2 route', () => {
      render(<Sidebar />, { wrapper })
      const fullNav = screen.getAllByRole('navigation', { name: 'Primary' })[0]
      expect(within(fullNav).getByRole('link', { name: 'Today' })).toHaveAttribute('href', '/')
      expect(within(fullNav).getByRole('link', { name: 'House' })).toHaveAttribute('href', '/house')
      expect(within(fullNav).getByRole('link', { name: 'Journal' })).toHaveAttribute('href', '/journal')
      expect(within(fullNav).getByRole('link', { name: 'Encyclopedia' })).toHaveAttribute('href', '/encyclopedia')
      expect(within(fullNav).getByRole('link', { name: 'Me' })).toHaveAttribute('href', '/me')
    })
  })

  describe('chrome triggers', () => {
    it('puts the Organiser and the bell on the rail as well as the full body', () => {
      render(<Sidebar />, { wrapper })
      expect(screen.getAllByRole('button', { name: 'Open organiser' })).toHaveLength(2)
      expect(screen.getAllByRole('button', { name: /^Notifications/ })).toHaveLength(2)
    })

    it('keeps both on a collapsed rail', () => {
      render(<Sidebar collapsed />, { wrapper })
      expect(screen.getByRole('button', { name: 'Open organiser' })).toBeEnabled()
      expect(screen.getByRole('button', { name: /^Notifications/ })).toBeEnabled()
    })
  })

  describe('search', () => {
    it('stubs both search controls while no page has registered a scope', () => {
      render(<Sidebar />, { wrapper })
      expect(screen.getByPlaceholderText('Search… (coming soon)')).toBeDisabled()
      expect(screen.getByRole('button', { name: 'Search (coming soon)' })).toBeDisabled()
    })

    it('focuses the full sidebar input on ⌘K / Ctrl+K', () => {
      render(
        <>
          <SearchablePage />
          <Sidebar />
        </>,
        { wrapper },
      )
      pressSearchShortcut()
      expect(screen.getByPlaceholderText('Search spaces…')).toHaveFocus()
    })

    it('opens the rail search with its input focused on ⌘K / Ctrl+K when collapsed', async () => {
      render(
        <>
          <SearchablePage />
          <Sidebar collapsed />
        </>,
        { wrapper },
      )
      pressSearchShortcut()
      const dialog = await screen.findByRole('dialog', { name: 'Search' })
      await waitFor(() => expect(within(dialog).getByRole('searchbox')).toHaveFocus())
    })

    it('opens the rail search from its magnifier and closes it on Escape', async () => {
      render(
        <>
          <SearchablePage />
          <Sidebar collapsed />
        </>,
        { wrapper },
      )
      const magnifier = screen.getByRole('button', { name: /^Search \(/ })
      fireEvent.click(magnifier)
      expect(magnifier).toHaveAttribute('aria-expanded', 'true')
      expect(await screen.findByRole('dialog', { name: 'Search' })).toBeInTheDocument()

      fireEvent.keyDown(document, { key: 'Escape' })
      await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Search' })).not.toBeInTheDocument())
    })

    it('ignores ⌘K / Ctrl+K while a dialog or drawer is open', () => {
      render(
        <>
          <SearchablePage />
          <Sidebar collapsed />
          <div role="dialog" aria-modal="true" aria-label="Some dialog" />
        </>,
        { wrapper },
      )
      pressSearchShortcut()
      expect(screen.queryByRole('dialog', { name: 'Search' })).not.toBeInTheDocument()
    })

    it('keeps the query when Escape closes the rail search', async () => {
      render(
        <>
          <SearchablePage />
          <QueryProbe />
          <Sidebar collapsed />
        </>,
        { wrapper },
      )
      pressSearchShortcut()
      const searchbox = within(await screen.findByRole('dialog', { name: 'Search' })).getByRole('searchbox')
      fireEvent.change(searchbox, { target: { value: 'monstera' } })

      const escapePress = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
      searchbox.dispatchEvent(escapePress)

      expect(escapePress.defaultPrevented).toBe(true)
      await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Search' })).not.toBeInTheDocument())
      expect(screen.getByRole('status', { name: 'Query' })).toHaveTextContent('monstera')
    })

    it('does not reopen the rail search when navigation returns to its page', async () => {
      render(
        <>
          <SearchablePage />
          <NavigateButtons />
          <Sidebar collapsed />
        </>,
        { wrapper },
      )
      pressSearchShortcut()
      expect(await screen.findByRole('dialog', { name: 'Search' })).toBeInTheDocument()

      fireEvent.click(screen.getByRole('button', { name: 'Go elsewhere' }))
      fireEvent.click(screen.getByRole('button', { name: 'Go back' }))

      await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Search' })).not.toBeInTheDocument())
    })
  })
})
