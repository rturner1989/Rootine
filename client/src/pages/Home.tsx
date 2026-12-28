import { useIsPresent } from 'motion/react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import House, { preloadStage } from '../components/House'
import Headline from '../components/home/Headline'
import HomeSkeleton from '../components/home/HomeSkeleton'
import Milestones from '../components/home/Milestones'
import NextFewDays from '../components/home/NextFewDays'
import SimpleView from '../components/home/SimpleView'
import Action from '../components/ui/Action'
import ErrorState from '../components/ui/errors/ErrorState'
import { useAchievements } from '../hooks/useAchievements'
import { usePlants } from '../hooks/usePlants'
import { useSpaces } from '../hooks/useSpaces'
import { PAGE_HEADING_ID } from '../utils/home/headings'
import { homeRooms } from '../utils/home/rooms'
import { houseRooms } from '../utils/house/rooms'

export default function Home() {
  const { data: plants, isPending: plantsPending, refetch: refetchPlants } = usePlants()
  const { data: spaces, isPending: spacesPending, refetch: refetchSpaces } = useSpaces()
  const milestones = useAchievements()
  const [searchParams] = useSearchParams()
  const location = useLocation()
  const [hasHouseFailed, setHasHouseFailed] = useState(false)
  const cardsRef = useRef<HTMLElement>(null)
  const [cardsWidth, setCardsWidth] = useState(0)

  // Only while the very first attempt is on its way. A failed one, its retry, or
  // one paused offline must not keep someone from their plants.
  const waitForMilestones = milestones.isLoading && !milestones.isFetched && milestones.failureCount === 0

  // Once open, Home stays open. A request paused offline starts when the
  // connection returns, and waiting for it then would close an open dialog.
  const [hasOpened, setHasOpened] = useState(false)
  const isReady = Boolean(plants && spaces) && (hasOpened || !waitForMilestones)
  if (isReady && !hasOpened) setHasOpened(true)

  // Until the house becomes Home only the address asks for it, and
  // any failure to draw it shows the Simple view instead, with no notice yet.
  const rooms = plants && spaces && isReady ? homeRooms(spaces, plants) : null
  // A Home sliding out still reads the next page's address, which has no view,
  // so it keeps the view it had rather than swapping to the list mid-exit.
  const isPresent = useIsPresent()
  const [wantsHouse, setWantsHouse] = useState(searchParams.get('view') === 'house')
  const asksForHouse = searchParams.get('view') === 'house'
  if (isPresent && asksForHouse !== wantsHouse) setWantsHouse(asksForHouse)
  const isHouse = wantsHouse && !hasHouseFailed && Boolean(rooms?.length)

  useLayoutEffect(() => {
    const cards = cardsRef.current
    if (!isHouse || !cards) return

    const observer = new ResizeObserver(() => setCardsWidth(cards.offsetWidth))
    observer.observe(cards)
    setCardsWidth(cards.offsetWidth)
    return () => observer.disconnect()
  }, [isHouse])

  useEffect(() => {
    if (wantsHouse) preloadStage()
  }, [wantsHouse])

  // The skip link changes only the query string, which the layout's focus move
  // ignores, so Home puts focus on its heading itself.
  useEffect(() => {
    const state = location.state as { focusHeading?: boolean } | null
    if (state?.focusHeading) document.getElementById(PAGE_HEADING_ID)?.focus()
  }, [location.state])

  function renderHouse(ready: {
    rooms: NonNullable<typeof rooms>
    plants: NonNullable<typeof plants>
    spaces: NonNullable<typeof spaces>
  }) {
    return (
      <>
        <Headline rooms={ready.rooms} hasAddSpace={false} />
        <div className="relative flex-1 min-h-0">
          <div className="absolute inset-y-0 left-0 z-10 flex">
            <aside ref={cardsRef} aria-label="This week and milestones" className="home-column !max-h-full !static">
              <NextFewDays plants={ready.plants} />
              <Milestones hasPlants={ready.plants.length > 0} />
            </aside>
          </div>
          <House
            rooms={houseRooms(ready.spaces, ready.plants)}
            clearLeft={cardsWidth}
            onFailed={() => setHasHouseFailed(true)}
          />
        </div>
      </>
    )
  }

  // Data first, so a refresh that fails keeps what is on screen.
  function renderBody() {
    if (plants && spaces && rooms) {
      if (isHouse) return renderHouse({ rooms, plants, spaces })

      return (
        <>
          {rooms.length > 0 && <Headline rooms={rooms} />}
          <div className="flex items-start gap-7">
            <div className="flex-1 min-w-0">
              <SimpleView rooms={rooms} />
            </div>
            <aside aria-label="This week and milestones" className="home-column">
              <NextFewDays plants={plants} />
              <Milestones hasPlants={plants.length > 0} />
            </aside>
          </div>
        </>
      )
    }

    // Not isLoading: a first load paused offline is pending without fetching.
    if (plantsPending || spacesPending || (plants && spaces)) return <HomeSkeleton />

    return (
      <ErrorState
        scheme="500"
        title={
          <>
            The house would not <em>open</em>
          </>
        }
        description="We could not load your rooms and plants. Nothing is lost. Try again in a moment."
        actions={
          <Action
            variant="flat-primary"
            onClick={() => {
              refetchPlants()
              refetchSpaces()
            }}
          >
            Try again
          </Action>
        }
      />
    )
  }

  return <div className={`flex flex-col flex-1 gap-6 p-6 ${isHouse ? 'min-h-0' : ''}`}>{renderBody()}</div>
}
