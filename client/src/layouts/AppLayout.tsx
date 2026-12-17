import { AnimatePresence, motion, useIsPresent, useReducedMotion, type Variants } from 'motion/react'
import type { ReactNode, Ref } from 'react'
import { Suspense, useEffect, useRef, useState } from 'react'
import { useLocation, useOutlet } from 'react-router-dom'
import AchievementSplash from '../components/AchievementSplash'
import AchievementsListener from '../components/AchievementsListener'
import Dock from '../components/Dock'
import MobileTopBar from '../components/MobileTopBar'
import NotificationsDrawer from '../components/NotificationsDrawer'
import OrganiserDrawer from '../components/OrganiserDrawer'
import AddPlantDialog from '../components/plants/AddPlantDialog'
import Sidebar from '../components/Sidebar'
import MobileSearchDrawer from '../components/search/MobileSearchDrawer'
import Action from '../components/ui/Action'
import ErrorBoundary from '../components/ui/errors/ErrorBoundary'
import ErrorState from '../components/ui/errors/ErrorState'
import ProgressBar from '../components/ui/ProgressBar'
import Skeleton from '../components/ui/Skeleton'
import { useToast } from '../context/ToastContext'
import { useAuth } from '../hooks/useAuth'
import { useFirstRunReveal } from '../hooks/useFirstRunReveal'
import { useSearchActions } from '../hooks/useSearch'
import { preloadAppPages } from '../pages/appPages'
import { type RouteDirection, routeDirection } from '../utils/routeDepth'

// Only seen if a page's code hasn't arrived yet (preloadAppPages usually wins
// that race), so it's a generic page outline rather than any one page's shape.
function RouteFallback() {
  return (
    <Skeleton.Region label="Loading page…" className="flex flex-col gap-6 p-6">
      <Skeleton variant="line" className="h-8 w-64" />
      <Skeleton.Text lines={2} className="max-w-md" />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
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
      description="The page tripped over a root. It's not your fault — try again, or head back to Today."
      actions={[
        <Action key="retry" type="button" variant="primary" onClick={reset}>
          Try again
        </Action>,
        <Action key="home" variant="secondary" to="/">
          Back to Today
        </Action>,
      ]}
    />
  )
}

type PageMotion = { direction: RouteDirection; reduceMotion: boolean }

const PAGE_SLIDE_PX = 24

const ENTRY_OFFSET: Record<RouteDirection, number> = {
  forward: PAGE_SLIDE_PX,
  back: -PAGE_SLIDE_PX,
  same: 0,
  none: 0,
}

function slideOffset({ direction, reduceMotion }: PageMotion): number {
  if (reduceMotion) return 0

  return ENTRY_OFFSET[direction]
}

// A slide carries meaning (deeper or back up), so it gets the time to read.
// A sideways tab switch carries none: the old page goes at once and the new
// one only fades in briefly, or the overlap reads as sluggish.
function isSlide(pageMotion: PageMotion): boolean {
  return slideOffset(pageMotion) !== 0
}

const pageVariants: Variants = {
  enter: (pageMotion: PageMotion) => ({ opacity: 0, x: slideOffset(pageMotion) }),
  present: (pageMotion: PageMotion) => ({
    opacity: 1,
    x: 0,
    transition: { duration: isSlide(pageMotion) ? 0.2 : 0.1, ease: 'easeOut' },
  }),
  exit: (pageMotion: PageMotion) => ({
    opacity: 0,
    x: -slideOffset(pageMotion),
    // 0.01, not 0: in the browser Motion treats a zero duration as unset and
    // falls back to its default, so the old tab page lingered ~150ms.
    transition: { duration: isSlide(pageMotion) ? 0.15 : 0.01, ease: 'easeIn' },
  }),
}

type RoutePageProps = { pageMotion: PageMotion; children: ReactNode; ref?: Ref<HTMLDivElement> }

// `inert` because popLayout lifts the leaving page out of flow and on top of
// the arriving one; without it the fading copy would swallow clicks and focus.
// The min-h-0 variant passes a page root's own bounding (Journal's internal
// scroll) through this wrapper, as if the root were still main's direct child.
function RoutePage({ pageMotion, children, ref }: RoutePageProps) {
  const isPresent = useIsPresent()

  return (
    <motion.div
      ref={ref}
      inert={!isPresent}
      custom={pageMotion}
      variants={pageVariants}
      initial="enter"
      animate="present"
      exit="exit"
      className="flex flex-col flex-1 has-[>.min-h-0]:min-h-0"
    >
      {children}
    </motion.div>
  )
}

// Direction comes from route depth, not history, so browser Back from a plant
// still slides back. It must be settled during render: the leaving page reads
// it through AnimatePresence's `custom` the moment its exit starts. Keyed by
// pathname so a query-string change (House's ?view=) never remounts the page.
function RouteTransition() {
  const location = useLocation()
  const outlet = useOutlet()
  const reduceMotion = useReducedMotion() ?? false
  const [lastRoute, setLastRoute] = useState<{ pathname: string; direction: RouteDirection }>({
    pathname: location.pathname,
    direction: 'none',
  })

  if (lastRoute.pathname !== location.pathname) {
    setLastRoute({ pathname: location.pathname, direction: routeDirection(lastRoute.pathname, location.pathname) })
  }

  const pageMotion = { direction: lastRoute.direction, reduceMotion }

  // overflow-x-clip, not hidden: a hidden box can still be scrolled by focus
  // moving into a page mid-slide, and would never scroll back (see #125).
  return (
    <div className="relative flex flex-col flex-1 overflow-x-clip has-[>*>.min-h-0]:min-h-0">
      <AnimatePresence mode="popLayout" initial={false} custom={pageMotion}>
        <RoutePage key={location.pathname} pageMotion={pageMotion}>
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

  const { isFirstRun } = useFirstRunReveal()
  const { user } = useAuth()
  const toast = useToast()
  const shouldReduceMotion = useReducedMotion()
  // Strict Mode double-invokes the toast effect in dev; the ref guard
  // keeps a single welcome toast regardless of how many times the effect
  // fires against the same mount.
  const welcomeToastFiredRef = useRef(false)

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
  const [drawerOpen, setDrawerOpen] = useState(false)
  const { closeMobileDrawer: closeSearchDrawer } = useSearchActions()

  // Move focus to <main> on every route change so screen-reader users hear
  // the new page's context instead of dead silence after a NavLink click.
  // previousPathRef starts seeded with the initial pathname so the first
  // render's effect run is a no-op (no focus steal on mount). Subsequent
  // changes update the ref and focus main.
  useEffect(() => {
    if (previousPathRef.current === location.pathname) return
    previousPathRef.current = location.pathname
    if (mainRef.current) {
      mainRef.current.scrollTop = 0
      mainRef.current.focus()
    }
    setDrawerOpen(false)
    closeSearchDrawer()
  }, [location.pathname, closeSearchDrawer])

  useEffect(() => {
    if (!isFirstRun || !user || welcomeToastFiredRef.current) return
    welcomeToastFiredRef.current = true
    const firstName = user.name?.split(' ')[0] ?? 'there'
    toast.info(`Welcome, ${firstName} 🌿`)
  }, [isFirstRun, user, toast])

  const animateMain = isFirstRun && !shouldReduceMotion

  return (
    <div className="h-dvh flex flex-col">
      {/* Skip link — first focusable element on the page. Appears on focus
          so keyboard users can jump past the Sidebar/Dock without Tabbing
          through every nav item first. */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:px-4 focus:py-2 focus:bg-forest focus:text-card focus:rounded-md focus:shadow-lg focus:no-underline"
      >
        Skip to main content
      </a>

      <Sidebar isFirstRun={isFirstRun} isOpen={drawerOpen} onClose={() => setDrawerOpen(false)} />
      <MobileTopBar isFirstRun={isFirstRun} onMenuOpen={() => setDrawerOpen(true)} />
      <ProgressBar />

      {animateMain ? (
        <motion.main
          ref={mainRef}
          id="main-content"
          tabIndex={-1}
          className="md:ml-[64px] desktop:ml-[260px] pt-[calc(env(safe-area-inset-top)+74px)] md:pt-0 pb-[calc(74px+clamp(2px,env(safe-area-inset-bottom),12px))] xs:pb-0 flex flex-col flex-1 min-h-0 overflow-y-auto focus:outline-none"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: 'easeOut', delay: 0.15 }}
        >
          <RouteTransition />
        </motion.main>
      ) : (
        <main
          ref={mainRef}
          id="main-content"
          tabIndex={-1}
          className="md:ml-[64px] desktop:ml-[260px] pt-[calc(env(safe-area-inset-top)+74px)] md:pt-0 pb-[calc(74px+clamp(2px,env(safe-area-inset-bottom),12px))] xs:pb-0 flex flex-col flex-1 min-h-0 overflow-y-auto focus:outline-none"
        >
          <RouteTransition />
        </main>
      )}

      <Dock isFirstRun={isFirstRun} />
      <NotificationsDrawer />
      <OrganiserDrawer />
      <MobileSearchDrawer />
      <AddPlantDialog />
      <AchievementsListener />
      <AchievementSplash />
    </div>
  )
}
