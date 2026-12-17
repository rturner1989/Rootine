import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import AppLayout from '../../src/layouts/AppLayout'

const motionSettings = vi.hoisted(() => ({ reduceMotion: false }))

vi.mock('motion/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('motion/react')>()),
  useReducedMotion: () => motionSettings.reduceMotion,
}))

vi.mock('../../src/hooks/useAuth', () => ({ useAuth: () => ({ user: { name: 'Rob Turner' } }) }))
vi.mock('../../src/hooks/useFirstRunReveal', () => ({ useFirstRunReveal: () => ({ isFirstRun: false }) }))
vi.mock('../../src/hooks/useSearch', () => ({ useSearchActions: () => ({ closeMobileDrawer: () => {} }) }))
vi.mock('../../src/context/ToastContext', () => ({ useToast: () => ({ info: () => {} }) }))

vi.mock('../../src/components/Sidebar', () => ({ default: () => null }))
vi.mock('../../src/components/MobileTopBar', () => ({ default: () => null }))
vi.mock('../../src/components/Dock', () => ({ default: () => null }))
vi.mock('../../src/components/NotificationsDrawer', () => ({ default: () => null }))
vi.mock('../../src/components/OrganiserDrawer', () => ({ default: () => null }))
vi.mock('../../src/components/plants/AddPlantDialog', () => ({ default: () => null }))
vi.mock('../../src/components/search/MobileSearchDrawer', () => ({ default: () => null }))
vi.mock('../../src/components/AchievementsListener', () => ({ default: () => null }))
vi.mock('../../src/components/AchievementSplash', () => ({ default: () => null }))
vi.mock('../../src/components/ui/ProgressBar', () => ({ default: () => null }))

function renderAt(path: string) {
  const router = createMemoryRouter(
    [
      {
        element: <AppLayout />,
        children: [
          { index: true, element: <p>Today page</p> },
          { path: 'house', element: <p>House page</p> },
          { path: 'journal', element: <p>Journal page</p> },
          { path: 'plants/:id', element: <p>Plant page</p> },
        ],
      },
    ],
    { initialEntries: [path] },
  )
  render(<RouterProvider router={router} />)

  async function navigate(to: string) {
    await act(async () => {
      await router.navigate(to)
    })
  }

  return { navigate }
}

function routePageOf(text: string): HTMLElement {
  const page = screen.getByText(text).parentElement
  if (!page) throw new Error(`no route page around "${text}"`)
  return page
}

describe('AppLayout page transitions', () => {
  beforeEach(() => {
    motionSettings.reduceMotion = false
  })

  it('renders the first page in place, without an entrance', () => {
    renderAt('/house')

    expect(routePageOf('House page').style.transform).toBe('none')
    expect(routePageOf('House page').style.opacity).toBe('1')
  })

  it('slides a deeper page in from the right', async () => {
    const { navigate } = renderAt('/house')

    await navigate('/plants/1')

    expect(routePageOf('Plant page').style.transform).toBe('translateX(24px)')
    expect(routePageOf('Plant page').style.opacity).toBe('0')
  })

  it('slides a shallower page in from the left', async () => {
    const { navigate } = renderAt('/plants/1')

    await navigate('/house')

    expect(routePageOf('House page').style.transform).toBe('translateX(-24px)')
  })

  it('cross-fades between pages at the same depth, without sliding', async () => {
    const { navigate } = renderAt('/')

    await navigate('/journal')

    expect(routePageOf('Journal page').style.transform).toBe('none')
    expect(routePageOf('Journal page').style.opacity).toBe('0')
  })

  // A sideways tab switch has nothing to say, so the old page must not linger
  // and overlap the new one; only a slide gets a visible exit.
  it('drops the old page at once on a same-depth switch, while a slide keeps its exit', async () => {
    const sideways = renderAt('/')
    await sideways.navigate('/journal')
    await waitFor(() => expect(screen.queryByText('Today page')).not.toBeInTheDocument(), { timeout: 60 })
    cleanup()

    const deeper = renderAt('/house')
    await deeper.navigate('/plants/1')
    expect(screen.getByText('House page')).toBeInTheDocument()
  })

  it('keeps the leaving page showing its own content, out of reach while it exits', async () => {
    const { navigate } = renderAt('/house')

    await navigate('/plants/1')

    const leavingPage = routePageOf('House page')
    expect(leavingPage).toHaveAttribute('inert')
    expect(routePageOf('Plant page')).not.toHaveAttribute('inert')
  })

  it('fades without any translate when reduced motion is on', async () => {
    motionSettings.reduceMotion = true
    const { navigate } = renderAt('/house')

    await navigate('/plants/1')

    expect(routePageOf('Plant page').style.transform).not.toContain('translate')
  })

  it('keeps the same page mounted when only the query string changes', async () => {
    const { navigate } = renderAt('/house')
    const page = routePageOf('House page')

    await navigate('/house?view=list')

    expect(routePageOf('House page')).toBe(page)
    expect(screen.getAllByText('House page')).toHaveLength(1)
  })

  it('moves focus to main and scrolls it back to the top after a navigation', async () => {
    const { navigate } = renderAt('/house')
    const main = screen.getByRole('main')
    main.scrollTop = 480

    await navigate('/plants/1')

    expect(main).toHaveFocus()
    expect(main.scrollTop).toBe(0)
  })
})
