import { AnimatePresence, motion, useIsPresent, useReducedMotionConfig, type Variants } from 'motion/react'
import type { ReactNode, Ref } from 'react'
import { Suspense, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { useLocation, useOutlet } from 'react-router-dom'
import AchievementSplash from '../components/AchievementSplash'
import AchievementsListener from '../components/AchievementsListener'
import NotificationsDrawer from '../components/NotificationsDrawer'
import AddPlantDialog from '../components/plants/AddPlantDialog'
import SearchDialog from '../components/search/SearchDialog'
import AddSpaceDialog from '../components/spaces/AddSpaceDialog'
import TopBar from '../components/TopBar'
import Action from '../components/ui/Action'
import ErrorBoundary from '../components/ui/errors/ErrorBoundary'
import ErrorState from '../components/ui/errors/ErrorState'
import ProgressBar from '../components/ui/ProgressBar'
import Skeleton from '../components/ui/Skeleton'
import { useToast } from '../context/ToastContext'
import { useAddSpace } from '../hooks/useAddSpace'
import { useAuth } from '../hooks/useAuth'
import { useFirstRunReveal } from '../hooks/useFirstRunReveal'
import { useRefreshOnNewDay } from '../hooks/useRefreshOnNewDay'
import { useSearchDialog } from '../hooks/useSearchDialog'
import { useVisit } from '../hooks/useVisit'
import { preloadAppPages } from '../pages/appPages'
import { asksForHouse } from '../utils/house/view'
import { isSearchShortcut } from '../utils/keyboardShortcut'
import { TRANSITION } from '../utils/motion'
import { type RouteDirection, routeDirection } from '../utils/routeDepth'

// Only seen if a page's code hasn't arrived yet (preloadAppPages usually wins
// that race), so it's a generic page outline rather than any one page's shape.
function RouteFallback() {
  return (
    <Skeleton.Region label="Loading page…" className="flex flex-col gap-6 p-6">
      <Skeleton variant="line" className="h-8 w-64" />
      <Skeleton.Text lines={2} className="max-w-md" />
      <div className="grid grid-cols-3 gap-4">
        <Skeleton className="h-40" />
        <Skeleton className="h-40" />
        <Skeleton className="h-40" />
      </div>
    </Skeleton.Region>
  )
}

function renderRouteError({ reset }: { reset: () => void }) {
  return (
    <ErrorState
      scheme="500"
      title={
        <>
          Something <em>wobbled</em> on our end
        </>
      }
      description="The page tripped over a root. It's not your fault — try again, or head back to Home."
      actions={[
        <Action key="retry" type="button" variant="primary" onClick={reset}>
          Try again
        </Action>,
        <Action key="home" variant="secondary" to="/">
          Back to Home
        </Action>,
      ]}
    />
  )
}

const PAGE_SLIDE_PX = 24

const ENTRY_OFFSET: Record<RouteDirection, number> = {
  forward: PAGE_SLIDE_PX,
  back: -PAGE_SLIDE_PX,
  same: 0,
  none: 0,
}

// Only the arriving page moves, and only sideways: the old page goes at once
// (two pages overlapping mid-slide read as a glitch), and nothing fades,
// because with the old page gone a fade-in shows the empty background for a
// frame. A deeper or shallower move slides into place; a tab switch, or any
// move with reduced motion on, is an instant swap. Reduced motion starts the
// page in place: MotionConfig would only snap the slide a frame after the
// offset painted. The exit is INSTANT_EXIT, not 0 (utils/motion.ts).
const pageVariants: Variants = {
  enter: (direction: RouteDirection) => ({ x: ENTRY_OFFSET[direction] }),
  present: { x: 0, transition: TRANSITION.pageEnter },
  exit: { opacity: 0, transition: TRANSITION.pageExit },
}

type RoutePageProps = { direction: RouteDirection; children: ReactNode; ref?: Ref<HTMLDivElement> }

// `inert` because popLayout lifts the leaving page out of flow and on top of
// the arriving one; without it the leaving copy would swallow clicks and focus.
// The min-h-0 variant passes a page root's own bounding (Journal's internal
// scroll) through this wrapper, as if the root were still main's direct child.
//
// The leaving copy is also positioned here: popLayout drops its own positioning
// just before it removes the copy, and on a slow machine the page was laid out
// in between, pushing the new page down and making the browser move the scroll.
function RoutePage({ direction, children, ref }: RoutePageProps) {
  const isPresent = useIsPresent()

  return (
    <motion.div
      ref={ref}
      inert={!isPresent}
      custom={direction}
      variants={pageVariants}
      initial="enter"
      animate="present"
      exit="exit"
      className={`flex flex-col flex-1 has-[>.min-h-0]:min-h-0 ${isPresent ? '' : 'absolute inset-x-0 top-0'}`}
    >
      {children}
    </motion.div>
  )
}

// Direction comes from route depth, not history, so browser Back from a plant
// still slides back. It must be settled during render: the leaving page reads
// it through AnimatePresence's `custom` the moment its exit starts. Keyed by
// pathname so a query-string change (Home's ?space_id=) never remounts the page.
function RouteTransition() {
  const location = useLocation()
  const outlet = useOutlet()
  const reduceMotion = useReducedMotionConfig() ?? false
  const [lastRoute, setLastRoute] = useState<{ pathname: string; direction: RouteDirection }>({
    pathname: location.pathname,
    direction: 'none',
  })

  if (lastRoute.pathname !== location.pathname) {
    setLastRoute({ pathname: location.pathname, direction: routeDirection(lastRoute.pathname, location.pathname) })
  }

  const direction = reduceMotion ? 'none' : lastRoute.direction

  // overflow-x-clip, not hidden: a hidden box can still be scrolled by focus
  // moving into a page mid-slide, and would never scroll back (see #125).
  return (
    <div className="relative flex flex-col flex-1 w-full max-w-[1600px] mx-auto overflow-x-clip has-[>*>.min-h-0]:min-h-0">
      <AnimatePresence mode="popLayout" initial={false} custom={direction}>
        <RoutePage key={location.pathname} direction={direction}>
          <Suspense fallback={<RouteFallback />}>
            <ErrorBoundary fallback={renderRouteError}>{outlet}</ErrorBoundary>
          </Suspense>
        </RoutePage>
      </AnimatePresence>
    </div>
  )
}

export default function AppLayout() {
  const mainRef = useRef<HTMLElement>(null)
  const location = useLocation()
  const previousPathRef = useRef(location.pathname)

  useRefreshOnNewDay()
  const { isFirstRun } = useFirstRunReveal()
  const { user } = useAuth()
  const { openKey: addSpaceKey, close: closeAddSpace } = useAddSpace()
  const { open: openSearch, close: closeSearch } = useSearchDialog()
  const toast = useToast()
  const reduceMotion = useReducedMotionConfig()
  const { hasJustArrived, isHouseOpening } = useVisit()
  // Arriving straight at the house, its opening is the reveal: the page does not
  // fade in under it, and the welcome waits until the house has opened.
  const isOnHouse = location.pathname === '/' && asksForHouse(new URLSearchParams(location.search))
  const [arrivedAtHouse] = useState(hasJustArrived && isOnHouse)
  const isWelcomeWaiting = isOnHouse && isHouseOpening
  const animateMain = isFirstRun && !reduceMotion && !arrivedAtHouse
  // Strict Mode double-invokes the toast effect in dev; the ref guard
  // keeps a single welcome toast regardless of how many times the effect
  // fires against the same mount.
  const welcomeToastFiredRef = useRef(false)

  // The browser's own ⌘K is stopped either way, so it can't take focus out of
  // an open dialog.
  const openSearchOnShortcut = useEffectEvent((event: KeyboardEvent) => {
    if (!isSearchShortcut(event)) return

    event.preventDefault()
    // biome-ignore lint/plugin: whether any dialog is open, wherever it was portalled; no one component holds them all
    if (!document.querySelector('[aria-modal="true"]')) openSearch()
  })

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => openSearchOnShortcut(event)
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  // Both dialogs keep their open state above the router, so it would outlive
  // the page they were opened on, and signing out.
  const closeDialogs = useEffectEvent(() => {
    closeSearch()
    closeAddSpace()
  })

  // biome-ignore lint/correctness/useExhaustiveDependencies: the path isn't read, its change is the trigger
  useEffect(() => () => closeDialogs(), [location.pathname])

  // Fetch every page's code while the browser is idle, so a first click on a
  // tab goes straight to the page's own skeleton instead of the route fallback.
  useEffect(() => {
    if ('requestIdleCallback' in window) {
      const idleId = window.requestIdleCallback(() => preloadAppPages())
      return () => window.cancelIdleCallback(idleId)
    }
    const timerId = setTimeout(() => preloadAppPages(), 1500)
    return () => clearTimeout(timerId)
  }, [])

  // Move focus to <main> on every route change so screen-reader users hear
  // the new page's context instead of dead silence after following a link.
  // previousPathRef starts seeded with the initial pathname so the first
  // render's effect run is a no-op (no focus steal on mount). Subsequent
  // changes update the ref and focus main.
  //
  // A layout effect, so it runs before the arriving page's own effects: a page
  // that scrolls to and focuses something (Home, one room) has the last word.
  useLayoutEffect(() => {
    if (mainRef.current) mainRef.current.scrollTop = 0
    if (previousPathRef.current === location.pathname) return
    previousPathRef.current = location.pathname
    mainRef.current?.focus()
  }, [location.pathname])

  useEffect(() => {
    if (!isFirstRun || !user || isWelcomeWaiting || welcomeToastFiredRef.current) return
    welcomeToastFiredRef.current = true
    const firstName = user.name.split(' ')[0]
    toast.info(`Welcome, ${firstName} 🌿`)
  }, [isFirstRun, user, toast, isWelcomeWaiting])

  return (
    <div className="garden-rows h-dvh flex flex-col">
      {/* Skip link — first focusable element on the page. Appears on focus
          so keyboard users can jump past the top bar. */}
      <a
        href="#main-content"
        className="skip-link fixed top-2 left-2 z-[100] px-4 py-2 bg-forest text-card rounded-md shadow-lg no-underline"
      >
        Skip to main content
      </a>

      <TopBar />
      <ProgressBar />

      {animateMain ? (
        <motion.main
          ref={mainRef}
          id="main-content"
          tabIndex={-1}
          className="flex flex-col flex-1 min-h-0 overflow-y-auto focus:outline-none"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...TRANSITION.expressive, delay: 0.15 }}
        >
          <RouteTransition />
        </motion.main>
      ) : (
        <main
          ref={mainRef}
          id="main-content"
          tabIndex={-1}
          className="flex flex-col flex-1 min-h-0 overflow-y-auto focus:outline-none"
        >
          <RouteTransition />
        </main>
      )}

      <NotificationsDrawer />
      <AddPlantDialog />
      <AddSpaceDialog key={addSpaceKey} />
      <SearchDialog />
      <AchievementsListener />
      <AchievementSplash />
    </div>
  )
}
