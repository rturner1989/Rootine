import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MotionConfig } from 'motion/react'
import { lazy, useEffect } from 'react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import VisitContext, { type Visit } from '../../src/context/VisitContext'
import { useRefreshOnNewDay } from '../../src/hooks/useRefreshOnNewDay'
import AppLayout from '../../src/layouts/AppLayout'

const { account, firstRun, toastInfo, openSearch, closeSearch, closeAddSpace } = vi.hoisted(() => ({
  account: { name: 'Rob Turner', home_view: 'house' },
  closeAddSpace: vi.fn(),
  closeSearch: vi.fn(),
  openSearch: vi.fn(),
  firstRun: vi.fn(() => ({ isFirstRun: false })),
  toastInfo: vi.fn(),
}))

// The real preload imports every page module mid-test, which slows the run
// enough to push motion past the frame these tests assert on.
vi.mock('../../src/pages/appPages', () => ({ preloadAppPages: vi.fn(() => Promise.resolve([])) }))

vi.mock('../../src/hooks/useAddSpace', () => ({ useAddSpace: () => ({ openKey: 0, close: closeAddSpace }) }))
vi.mock('../../src/hooks/useSearchDialog', () => ({
  useSearchDialog: () => ({ open: openSearch, close: closeSearch }),
}))
vi.mock('../../src/hooks/useAuth', () => ({ useAuth: () => ({ user: account }) }))
vi.mock('../../src/hooks/useFirstRunReveal', () => ({ useFirstRunReveal: () => firstRun() }))
vi.mock('../../src/hooks/useRefreshOnNewDay', () => ({ useRefreshOnNewDay: vi.fn() }))
vi.mock('../../src/context/ToastContext', () => ({ useToast: () => ({ info: toastInfo }) }))

vi.mock('../../src/components/TopBar', () => ({ default: () => <a href="/journal">Bar link</a> }))
vi.mock('../../src/components/NotificationsDrawer', () => ({ default: () => null }))
vi.mock('../../src/components/plants/AddPlantDialog', () => ({ default: () => null }))
vi.mock('../../src/components/spaces/AddSpaceDialog', () => ({ default: () => null }))
vi.mock('../../src/components/search/SearchDialog', () => ({ default: () => null }))
vi.mock('../../src/components/AchievementsListener', () => ({ default: () => null }))
vi.mock('../../src/components/AchievementSplash', () => ({ default: () => null }))
vi.mock('../../src/components/ui/ProgressBar', () => ({ default: () => null }))

const visitStub = (overrides: Partial<Visit>): Visit => ({
  hasJustArrived: false,
  isHouseOpening: false,
  arrive: vi.fn(),
  spendArrival: vi.fn(),
  setHouseOpening: vi.fn(),
  houseFailure: null,
  isTryingHouse: false,
  failHouse: vi.fn(),
  tryHouse: vi.fn(),
  restoreHouse: vi.fn(),
  forget: vi.fn(),
  ...overrides,
})

// Stands in for a page whose code chunk hasn't arrived: suspends forever.
const NeverLoads = lazy(() => new Promise<{ default: () => null }>(() => {}))

// Stands in for Home, which scrolls to the room in its address.
function ScrollsItself() {
  useEffect(() => {
    screen.getByRole('main').scrollTop = 300
  }, [])
  return <p>Scrolled page</p>
}

type RenderOptions = { reducedMotion?: 'always' | 'never'; visit?: Partial<Visit> }

function renderAt(path: string, { reducedMotion = 'never', visit = {} }: RenderOptions = {}) {
  const router = createMemoryRouter(
    [
      {
        element: <AppLayout />,
        children: [
          {
            element: <p>Home page</p>,
            children: [
              { index: true, element: null },
              { path: 'spaces/:id', element: null },
              { path: 'plants/:id/summary', element: null },
            ],
          },
          { path: 'me', element: <p>Me page</p> },
          { path: 'journal', element: <p>Journal page</p> },
          { path: 'plants/:id', element: <p>Plant page</p> },
          { path: 'spaces/:spaceId/plants/:id', element: <p>Plant page</p> },
          { path: 'scrolls', element: <ScrollsItself /> },
          { path: 'slow', element: <NeverLoads /> },
        ],
      },
    ],
    { initialEntries: [path] },
  )
  const tree = (shownVisit: Partial<Visit>) => (
    <MotionConfig reducedMotion={reducedMotion}>
      <VisitContext.Provider value={visitStub(shownVisit)}>
        <RouterProvider router={router} />
      </VisitContext.Provider>
    </MotionConfig>
  )
  const { unmount, rerender } = render(tree(visit))
  const showVisit = (next: Partial<Visit>) => rerender(tree(next))

  async function navigate(to: string) {
    await act(async () => {
      await router.navigate(to)
    })
  }

  return { navigate, unmount, showVisit }
}

// Motion may already have advanced a frame when these run, so read where the
// entering page started rather than demanding the exact first frame.
function translateXOf(element: HTMLElement): number {
  const match = element.style.transform.match(/translateX\((-?[\d.]+)px\)/)
  return match ? Number(match[1]) : 0
}

// No inline opacity means motion isn't fading it: fully opaque.
function opacityOf(element: HTMLElement): number {
  return element.style.opacity === '' ? 1 : Number(element.style.opacity)
}

function routePageOf(text: string): HTMLElement {
  const page = screen.getByText(text).parentElement
  if (!page) throw new Error(`no route page around "${text}"`)
  return page
}

describe('AppLayout day change', () => {
  it('watches for the new day on a page that shows no day of its own', () => {
    vi.mocked(useRefreshOnNewDay).mockClear()
    renderAt('/me')

    expect(useRefreshOnNewDay).toHaveBeenCalled()
  })
})

describe('AppLayout search shortcut', () => {
  const pressShortcut = () => fireEvent.keyDown(window, { key: 'k', metaKey: true })

  beforeEach(() => {
    openSearch.mockClear()
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue('MacIntel')
  })
  afterEach(() => {
    vi.restoreAllMocks()
    document.body.innerHTML = ''
  })

  it("opens search in place of the browser's own shortcut", () => {
    renderAt('/me')

    const wasLeftToBrowser = pressShortcut()
    expect(openSearch).toHaveBeenCalledOnce()
    expect(wasLeftToBrowser).toBe(false)
  })

  it('does nothing while a dialog is open, search itself included', () => {
    renderAt('/me')
    document.body.insertAdjacentHTML('beforeend', '<div role="dialog" aria-modal="true"></div>')

    pressShortcut()
    expect(openSearch).not.toHaveBeenCalled()
  })

  it('stops listening once the layout goes', () => {
    const { unmount } = renderAt('/me')
    unmount()

    pressShortcut()
    expect(openSearch).not.toHaveBeenCalled()
  })
})

describe('AppLayout page transitions', () => {
  it('renders the first page in place, without an entrance', () => {
    renderAt('/me')

    expect(routePageOf('Me page').style.transform).toBe('none')
    expect(opacityOf(routePageOf('Me page'))).toBe(1)
  })

  it('slides a deeper page in from the right', async () => {
    const { navigate } = renderAt('/me')

    await navigate('/plants/1')

    expect(translateXOf(routePageOf('Plant page'))).toBeGreaterThan(20)
    // Fully opaque from the first frame: the old page is already gone, so a
    // fade-in would show the empty background for a moment.
    expect(opacityOf(routePageOf('Plant page'))).toBe(1)
  })

  it('slides a shallower page in from the left', async () => {
    const { navigate } = renderAt('/plants/1')

    await navigate('/me')

    expect(translateXOf(routePageOf('Me page'))).toBeLessThan(-20)
  })

  it('swaps pages at the same depth instantly, with no slide or fade', async () => {
    const { navigate } = renderAt('/')

    await navigate('/journal')

    expect(translateXOf(routePageOf('Journal page'))).toBe(0)
    expect(opacityOf(routePageOf('Journal page'))).toBe(1)
  })

  it('drops the old page at once on a sideways switch', async () => {
    const { navigate } = renderAt('/')
    await navigate('/journal')
    await waitFor(() => expect(screen.queryByText('Home page')).not.toBeInTheDocument(), { timeout: 60 })
  })

  // A slide only moves the arriving page: two pages sliding past each other
  // read as a glitch on busy screens like the Encyclopedia grid.
  it('drops the old page at once when sliding deeper, so the two never overlap', async () => {
    const { navigate } = renderAt('/me')
    await navigate('/plants/1')
    await waitFor(() => expect(screen.queryByText('Me page')).not.toBeInTheDocument(), { timeout: 60 })
  })

  it("shows a page outline, not a spinner, while a page's code is still loading", async () => {
    renderAt('/slow')

    expect(await screen.findByRole('status')).toHaveTextContent('Loading page…')
    expect(document.querySelector('main .skeleton-shimmer')).not.toBeNull()
  })

  it('keeps the leaving page showing its own content, out of reach while it exits', async () => {
    const { navigate } = renderAt('/me')

    await navigate('/plants/1')

    const leavingPage = routePageOf('Me page')
    expect(leavingPage).toHaveAttribute('inert')
    expect(routePageOf('Plant page')).not.toHaveAttribute('inert')
  })

  it('swaps in place, without any translate, when reduced motion is on', async () => {
    const { navigate } = renderAt('/me', { reducedMotion: 'always' })

    await navigate('/plants/1')

    expect(routePageOf('Plant page').style.transform).not.toContain('translate')
  })

  it('keeps the same page mounted when only the query string changes', async () => {
    const { navigate } = renderAt('/me')
    const page = routePageOf('Me page')

    await navigate('/me?view=list')

    expect(routePageOf('Me page')).toBe(page)
    expect(screen.getAllByText('Me page')).toHaveLength(1)
  })

  it.each([
    ['Home', 'Home page', ['/', '/spaces/3', '/spaces/4', '/plants/7/summary', '/']],
    ["a plant's page", 'Plant page', ['/spaces/3/plants/7', '/spaces/4/plants/7', '/plants/7']],
  ])('keeps %s mounted through all its addresses, its focus and scroll left alone', async (_page, text, addresses) => {
    const { navigate } = renderAt(addresses[0])
    const page = routePageOf(text)
    const main = screen.getByRole('main')
    main.scrollTop = 480

    for (const address of addresses.slice(1)) {
      await navigate(address)
      expect(routePageOf(text)).toBe(page)
    }
    expect(screen.getAllByText(text)).toHaveLength(1)
    expect(main).not.toHaveFocus()
    expect(main.scrollTop).toBe(480)
  })

  it('slides from a room to its plant, as another page', async () => {
    const { navigate } = renderAt('/spaces/3')
    await navigate('/spaces/3/plants/7')

    expect(translateXOf(routePageOf('Plant page'))).toBeGreaterThan(0)
    expect(screen.getByRole('main')).toHaveFocus()
  })

  it('moves focus to main and scrolls it back to the top after a navigation', async () => {
    const { navigate } = renderAt('/me')
    const main = screen.getByRole('main')
    main.scrollTop = 480

    await navigate('/plants/1')

    expect(main).toHaveFocus()
    expect(main.scrollTop).toBe(0)
  })

  it('leaves the scroll to a page that sets its own', async () => {
    const { navigate } = renderAt('/me')
    await navigate('/scrolls')

    expect(screen.getByRole('main').scrollTop).toBe(300)
  })
})

describe('AppLayout dialogs', () => {
  beforeEach(() => {
    closeSearch.mockClear()
    closeAddSpace.mockClear()
  })

  it('close when the page under them changes, and not for a new query string', async () => {
    const { navigate } = renderAt('/me')
    await navigate('/me?view=list')
    expect(closeSearch).not.toHaveBeenCalled()

    await navigate('/journal')
    expect(closeSearch).toHaveBeenCalledOnce()
    expect(closeAddSpace).toHaveBeenCalledOnce()
  })

  it('stay open while Home goes from one of its addresses to another', async () => {
    const { navigate } = renderAt('/')
    await navigate('/spaces/3')
    await navigate('/plants/7/summary')
    expect(closeSearch).not.toHaveBeenCalled()

    await navigate('/plants/7')
    expect(closeSearch).toHaveBeenCalledOnce()
  })

  it('close with the layout, so signing back in starts without them', () => {
    const { unmount } = renderAt('/me')
    unmount()

    expect(closeSearch).toHaveBeenCalledOnce()
    expect(closeAddSpace).toHaveBeenCalledOnce()
  })
})

describe('AppLayout skip link', () => {
  it('is the first stop, ahead of the bar, and points at the page', async () => {
    renderAt('/')

    await userEvent.tab()

    expect(screen.getByRole('link', { name: /skip to/i })).toHaveFocus()
    expect(screen.getByRole('link', { name: /skip to/i })).toHaveAttribute('href', '#main-content')
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main-content')
    await userEvent.tab()
    expect(screen.getByRole('link', { name: 'Bar link' })).toHaveFocus()
  })

  it('stays hidden until keyboard focus through the shared skip-link utility', () => {
    renderAt('/')

    expect(screen.getByRole('link', { name: /skip to/i })).toHaveClass('skip-link')
  })
})

describe('AppLayout first run', () => {
  beforeEach(() => {
    toastInfo.mockClear()
    firstRun.mockReturnValue({ isFirstRun: true })
  })
  afterEach(() => {
    firstRun.mockReturnValue({ isFirstRun: false })
    account.home_view = 'house'
  })

  it('fades the page in and sends one welcome toast', () => {
    renderAt('/')

    expect(opacityOf(screen.getByRole('main'))).toBeLessThan(1)
    expect(toastInfo).toHaveBeenCalledOnce()
  })

  it('leaves the reveal to the house when it opens for them, and welcomes them once it has', () => {
    const { showVisit } = renderAt('/', { visit: { hasJustArrived: true, isHouseOpening: true } })
    expect(opacityOf(screen.getByRole('main'))).toBe(1)
    expect(toastInfo).not.toHaveBeenCalled()

    showVisit({ isHouseOpening: true })
    expect(toastInfo).not.toHaveBeenCalled()

    showVisit({})
    expect(toastInfo).toHaveBeenCalledOnce()
    showVisit({ isHouseOpening: true })
    showVisit({})
    expect(toastInfo).toHaveBeenCalledOnce()
  })

  it('welcomes someone who leaves Home while the house is still opening', async () => {
    const { navigate } = renderAt('/', { visit: { isHouseOpening: true } })
    expect(toastInfo).not.toHaveBeenCalled()

    await navigate('/me')
    expect(toastInfo).toHaveBeenCalledOnce()
  })

  it.each([
    ['saved', 'simple', '/', {}],
    ['asked for', 'house', '/?view=simple', {}],
    ['standing in for a house that failed', 'house', '/', { houseFailure: 'no-3d' as const }],
  ])('welcomes someone at once on the Simple view, %s, where no house opens', (_why, saved, path, trouble) => {
    account.home_view = saved
    renderAt(path, { visit: { hasJustArrived: true, isHouseOpening: true, ...trouble } })

    expect(toastInfo).toHaveBeenCalledOnce()
  })
})
