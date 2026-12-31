import { AnimatePresence, motion, useIsPresent, useReducedMotionConfig } from 'motion/react'
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import House, { preloadStage } from '../components/House'
import Headline from '../components/home/Headline'
import HomeFailed from '../components/home/HomeFailed'
import HomeSkeleton from '../components/home/HomeSkeleton'
import HouseSkeleton from '../components/home/HouseSkeleton'
import Milestones from '../components/home/Milestones'
import NextFewDays from '../components/home/NextFewDays'
import NoRooms from '../components/home/NoRooms'
import ShutHouse from '../components/home/ShutHouse'
import SimpleView from '../components/home/SimpleView'
import DetailsColumn from '../components/house/DetailsColumn'
import QuickLook from '../components/house/QuickLook'
import ArchivedSpacesDialog from '../components/spaces/ArchivedSpacesDialog'
import Skeleton from '../components/ui/Skeleton'
import { SpaceActionsProvider } from '../context/SpaceActionsContext'
import { useAchievements } from '../hooks/useAchievements'
import { useHouseStanding } from '../hooks/useHouseStanding'
import { useHouseView } from '../hooks/useHouseView'
import { usePlants } from '../hooks/usePlants'
import { useSpaces } from '../hooks/useSpaces'
import type { Plant } from '../types/plant'
import { isFocusLostOrIn } from '../utils/focus'
import { pickedMilestone } from '../utils/home/milestones'
import { homeRooms } from '../utils/home/rooms'
import { houseRooms } from '../utils/house/rooms'
import { isShut } from '../utils/house/standing'
import { asksForHouse, HOUSE_VIEW, type HouseView } from '../utils/house/view'
import { keepNewest } from '../utils/keepElement'
import { DURATION, FADE } from '../utils/motion'

// One thing taking another's place in the same spot: both stand there while they
// cross, so nothing below them jumps. A name of null is nothing at all.
function Swap({ name, children }: { name: string | null; children: ReactNode }) {
  return (
    <div className="grid grid-rows-[minmax(0,1fr)] [&>*]:col-start-1 [&>*]:row-start-1 h-full">
      <AnimatePresence initial={false}>
        {name && (
          <motion.div key={name} {...FADE} className="flex flex-col min-w-0 min-h-0">
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export default function Home() {
  const { data: plants, isPending: plantsPending, refetch: refetchPlants } = usePlants()
  const { data: spaces, isPending: spacesPending, refetch: refetchSpaces } = useSpaces()
  const milestones = useAchievements()
  const [searchParams] = useSearchParams()
  const location = useLocation()
  const [hasHouseFailed, setHasHouseFailed] = useState(false)
  const cardsRef = useRef<HTMLDivElement>(null)
  const [cardsWidth, setCardsWidth] = useState(0)
  // The page heading, drawn by the headline or beside the shut house. As one
  // fades out the other is already there.
  const headingRef = useRef<HTMLHeadingElement>(null)
  const keepHeading = (heading: HTMLHeadingElement | null) => keepNewest(headingRef, heading)
  const focusHeading = () => headingRef.current?.focus()
  // The plant buttons on the house and the details columns in front of it (the
  // last one may still be fading out), which focus returns to and leaves from.
  const plantButtons = useRef(new Map<number, HTMLElement>())
  const detailsColumns = useRef(new Set<HTMLElement>())
  // The medal picked on the Milestones card, and how many times one was
  // chosen: the house dots that medal's pot, and pulses the dot on a choice.
  const [medalPick, setMedalPick] = useState<{ id: number | null; count: number }>({ id: null, count: 0 })
  const milestoneProps = {
    pickedId: medalPick.id,
    onPick: (achievementId: number) => setMedalPick((previous) => ({ id: achievementId, count: previous.count + 1 })),
  }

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
  const isHouseAsked = asksForHouse(searchParams)
  const [wantsHouse, setWantsHouse] = useState(isHouseAsked)
  if (isPresent && isHouseAsked !== wantsHouse) setWantsHouse(isHouseAsked)
  const isHouse = wantsHouse && !hasHouseFailed
  // Not isLoading: a first load paused offline is pending without fetching.
  const hasFailed = !rooms && !plantsPending && !spacesPending && !(plants && spaces)
  const roomCount = rooms ? rooms.length : null
  // The shut house's archived spaces: a room restored from there is a first room.
  const [isArchivedOpen, setIsArchivedOpen] = useState(false)
  const { standing, isArrival, onOpened } = useHouseStanding({
    isHouse,
    hasFailed,
    roomCount,
    isRestoring: isArchivedOpen,
  })
  // What the drawing shows by now, which may be behind how the house stands:
  // its code loads, and one thing fades out before the next is drawn.
  const [drawn, setDrawn] = useState<'nothing' | 'shut' | 'house'>('nothing')
  const [hasModel, setHasModel] = useState(false)
  if (!isHouse && (drawn !== 'nothing' || hasModel)) {
    setDrawn('nothing')
    setHasModel(false)
  }
  // Its dialog goes with the house, and must not be waiting on the way back.
  if (!isHouse && isArchivedOpen) setIsArchivedOpen(false)
  const isStillShut = isShut(standing) || (standing === 'opening' && drawn !== 'house')
  const isLoading = !hasFailed && (!rooms || (isStillShut && isArrival))
  // The page's place for the shut house, which the drawing lines up with.
  const slotRef = useRef<HTMLDivElement>(null)
  const keepSlot = (slot: HTMLDivElement | null) => keepNewest(slotRef, slot)
  const shutRef = useRef<HTMLDivElement>(null)
  const keepShut = (shut: HTMLDivElement | null) => keepNewest(shutRef, shut)
  const isReducedMotion = useReducedMotionConfig() ?? false
  const [stageView, setStageView] = useState<HouseView>(HOUSE_VIEW)
  // The plant whose details may show: set once its move has finished, so a
  // second plant's details never show before their own move.
  const [detailsPlantId, setDetailsPlantId] = useState<number | null>(null)
  const [isHeroAway, setIsHeroAway] = useState(false)
  const houseView = useHouseView({
    isReady: isHouse && standing === 'open' && drawn === 'house',
    isPresent,
    plants: plants ?? [],
    plantButtons,
    detailsColumns,
    focusHeading,
    isHouseSettled: stageView.kind === 'house' && !isHeroAway,
  })
  // The plant forward stays drawn in its room until the stage has brought it
  // home, even once the address no longer asks for it.
  const [keptPlantId, setKeptPlantId] = useState<number | null>(null)
  const wantedPlantId = houseView.wantedPlantId
  if (isHouse && wantedPlantId !== null && wantedPlantId !== keptPlantId) setKeptPlantId(wantedPlantId)
  if (!isHouse && keptPlantId !== null) setKeptPlantId(null)

  // Bringing a plant forward runs in three steps: the display elements (title,
  // cards, labels, move buttons) leave, then the house moves and the plant
  // comes forward, then its details arrive. Back runs the other way, and the
  // display elements return once the stage says the plant is home.
  const askedView = houseView.view
  const askedKey = askedView.kind === 'plant' ? askedView.plantId : 'house'
  // Without the house (another page, the Simple view, a failed drawing) no
  // stage will report the plant home, so the sequence starts over.
  if (!isHouse && (isHeroAway || detailsPlantId !== null || stageView.kind !== 'house')) {
    setIsHeroAway(false)
    setDetailsPlantId(null)
    setStageView(HOUSE_VIEW)
  }
  // Back before the stage was sent forward: no plant will come home, so the one
  // kept drawn for its visit goes now, before focus is placed.
  if (wantedPlantId === null && keptPlantId !== null && stageView.kind === 'house' && !isHeroAway) setKeptPlantId(null)
  const isDisplayHidden = askedView.kind === 'plant' || stageView.kind === 'plant' || isHeroAway
  const [titleHeight, setTitleHeight] = useState(0)
  const titleRef = useRef<HTMLDivElement>(null)

  // biome-ignore lint/correctness/useExhaustiveDependencies: the asked view's change is the trigger
  useEffect(() => {
    const toMs = isReducedMotion ? 0 : 1000
    setDetailsPlantId(null)
    if (askedView.kind === 'plant') {
      const toStage = setTimeout(() => {
        setStageView(askedView)
        setIsHeroAway(true)
      }, DURATION.standard * toMs)
      const toDetails = setTimeout(
        () => setDetailsPlantId(askedView.plantId),
        (DURATION.standard + DURATION.expressive) * toMs,
      )
      return () => {
        clearTimeout(toStage)
        clearTimeout(toDetails)
      }
    }
    const toStage = setTimeout(() => setStageView(HOUSE_VIEW), DURATION.standard * toMs)
    return () => clearTimeout(toStage)
  }, [askedKey])

  useLayoutEffect(() => {
    const cards = cardsRef.current
    if (!isHouse || !cards) return

    // With no title or cards the house is shut, or on its way there: the last
    // strips stand, so the rooms don't move as they fade out.
    const title = titleRef.current
    const measure = () => {
      if (cards.offsetWidth === 0) return

      setCardsWidth(cards.offsetWidth)
      setTitleHeight(title?.offsetHeight ?? 0)
    }
    const observer = new ResizeObserver(measure)
    observer.observe(cards)
    if (title) observer.observe(title)
    measure()
    return () => observer.disconnect()
  }, [isHouse])

  useEffect(() => {
    if (wantsHouse) preloadStage()
  }, [wantsHouse])

  // The picture stands in until the drawing has faded in over it.
  useEffect(() => {
    if (drawn === 'nothing') return

    const covered = setTimeout(() => setHasModel(true), DURATION.large * 1000)
    return () => clearTimeout(covered)
  }, [drawn])

  // The skip link changes only the query string, which the layout's focus move
  // ignores, so Home puts focus on its heading itself.
  useEffect(() => {
    const state = location.state as { focusHeading?: boolean } | null
    if (state?.focusHeading) headingRef.current?.focus()
  }, [location.state])

  // Try again goes once it has worked, and hands focus to the page's heading,
  // unless the person has moved on while it loaded. An arrival has no heading
  // until its house has started to open.
  const retriedFromRef = useRef<Element | null>(null)
  const hasHeading = rooms !== null && !isLoading
  useEffect(() => {
    const retriedFrom = retriedFromRef.current
    if (!hasHeading || !retriedFrom) return

    retriedFromRef.current = null
    if (isFocusLostOrIn(retriedFrom)) headingRef.current?.focus({ preventScroll: true })
  }, [hasHeading])

  function retry() {
    retriedFromRef.current = document.activeElement
    refetchPlants()
    refetchSpaces()
    // The Simple view may be standing in for a house whose code failed as well.
    setHasHouseFailed(false)
  }

  // What stands beside the shut house: nothing for someone who has just arrived,
  // why it is shut for everyone else. A first room keeps its words until the
  // drawing takes over.
  function renderBesideShut() {
    if (standing === 'shut-unlit') return <HomeFailed onRetry={retry} headingRef={keepHeading} />
    if (isArrival) return null

    return (
      <NoRooms
        headingRef={keepHeading}
        explanation="Add your first space and the house opens up so you can see inside. Every space you add after that becomes another room."
        onOpenArchived={() => setIsArchivedOpen(true)}
      />
    )
  }

  // Which of those stands there, so that only a real change crosses over: the
  // words beside a first room are the same ones as it starts to open.
  function besideShut() {
    if (standing === 'shut-unlit') return 'failure'
    return isArrival ? 'nothing' : 'invitation'
  }

  // One tree for every way the house stands, so its canvas is never replaced;
  // what is round it comes and goes (house doc §9.3).
  function renderHouse() {
    const isAlone = isStillShut && !isArrival
    const shownRooms = rooms && plants && spaces ? houseRooms(spaces, plants, keptPlantId) : null
    const drawnPlants = new Map(
      (shownRooms ?? []).flatMap((room) => room.plants.map(({ id, plant }) => [id, plant.nickname] as const)),
    )
    const pickedPlantId = pickedMilestone(milestones.data ?? [], medalPick.id)?.plant_id ?? null
    const dotPlantId = pickedPlantId !== null && drawnPlants.has(pickedPlantId) ? pickedPlantId : null

    function renderTitle() {
      if (isAlone) return null
      if (isLoading || !rooms) return <HouseSkeleton.Headline isBlank={isArrival} />

      return <Headline rooms={rooms} hasAddSpace={false} headingRef={keepHeading} />
    }

    function renderCards() {
      if (isAlone) return null
      if (isLoading || !plants) return <HouseSkeleton.Cards />

      return (
        <>
          <NextFewDays plants={plants} onOpen={(plantId) => houseView.openView({ kind: 'plant', plantId })} />
          <Milestones hasPlants={plants.length > 0} drawnPlants={drawnPlants} {...milestoneProps} />
        </>
      )
    }

    const stage = isLoading ? 'loading' : 'loaded'
    // Someone arriving sees it beside the cards on their way; otherwise it is alone.
    const shutLeft = isArrival ? cardsWidth : 0
    const beside = besideShut()
    const isWaitingForRooms = !isStillShut && standing !== 'opening' && drawn !== 'house'

    return (
      <div className="relative flex flex-1 min-h-0 flex-col">
        {isLoading && <Skeleton.Status label="Opening the house…" />}
        <div
          ref={titleRef}
          inert={isDisplayHidden}
          className={`relative z-10 pointer-events-none transition-opacity duration-standard ease-enter ${isDisplayHidden ? 'opacity-0' : ''}`}
        >
          <Swap name={isAlone ? null : stage}>
            <div className="pb-6">{renderTitle()}</div>
          </Swap>
        </div>
        <div className="relative z-10 flex-1 min-h-0 pointer-events-none">
          <div
            inert={isDisplayHidden}
            className={`pointer-events-auto absolute inset-y-0 left-0 flex transition-opacity duration-standard ease-enter ${isDisplayHidden ? 'opacity-0' : ''}`}
          >
            <div ref={cardsRef} className="-ml-4">
              <Swap name={isAlone ? null : stage}>
                <aside
                  aria-label="This week and milestones"
                  aria-hidden={isLoading || undefined}
                  className="home-column flex-1 min-h-0 !max-h-none !static !mx-0"
                >
                  {renderCards()}
                </aside>
              </Swap>
            </div>
          </div>
        </div>
        <AnimatePresence initial={false}>
          {isWaitingForRooms && (
            <motion.div
              key="bare-rooms"
              {...FADE}
              className="absolute right-0 bottom-0 flex items-center justify-center p-6"
              style={{ left: cardsWidth, top: titleHeight }}
            >
              <HouseSkeleton.Rooms />
            </motion.div>
          )}
          {isStillShut && (
            <motion.div
              key={beside}
              ref={keepShut}
              {...FADE}
              className="absolute inset-0 flex flex-col justify-center"
              style={{ left: shutLeft }}
            >
              <ShutHouse isLit={standing !== 'shut-unlit'} hasPicture={!hasModel} slotRef={keepSlot}>
                {renderBesideShut()}
              </ShutHouse>
            </motion.div>
          )}
        </AnimatePresence>
        <House
          rooms={shownRooms}
          standing={standing}
          slotRef={slotRef}
          shutRef={shutRef}
          besideShut={beside}
          dotPlantId={dotPlantId}
          dotPulse={medalPick.count}
          clearLeft={cardsWidth}
          clearTop={titleHeight}
          isDisplayHidden={isDisplayHidden}
          onFailed={() => setHasHouseFailed(true)}
          onFocusHeading={focusHeading}
          plantButtons={plantButtons}
          view={stageView}
          onOpenView={houseView.openView}
          onCloseView={houseView.closeView}
          onDrawn={setDrawn}
          onOpened={onOpened}
          onHeroHome={() => {
            setKeptPlantId(wantedPlantId)
            setIsHeroAway(false)
          }}
        />
        <AnimatePresence>{plants && renderDetails(plants)}</AnimatePresence>
        <ArchivedSpacesDialog open={isArchivedOpen} onClose={() => setIsArchivedOpen(false)} />
      </div>
    )
  }

  function renderDetails(allPlants: Plant[]) {
    const shown = askedView
    if (shown.kind !== 'plant' || detailsPlantId !== shown.plantId) return null

    const plant = allPlants.find(({ id }) => id === shown.plantId)
    if (!plant) return null

    return (
      <DetailsColumn
        ref={(column) => {
          if (!column) return
          detailsColumns.current.add(column)
          return () => {
            detailsColumns.current.delete(column)
          }
        }}
        key={`plant-${plant.id}`}
        label={plant.nickname}
        onClose={houseView.closeView}
      >
        <QuickLook plant={plant} />
      </DetailsColumn>
    )
  }

  // Data first, so a refresh that fails keeps what is on screen.
  function renderBody() {
    if (isHouse) return renderHouse()
    if (hasFailed)
      return (
        <div className="flex flex-1 flex-col justify-center">
          <ShutHouse isLit={false}>
            <HomeFailed onRetry={retry} headingRef={keepHeading} />
          </ShutHouse>
        </div>
      )
    if (!rooms || !plants) return <HomeSkeleton />

    return (
      <>
        {rooms.length > 0 && <Headline rooms={rooms} headingRef={keepHeading} />}
        <div className="flex items-start gap-7">
          <div className="flex-1 min-w-0">
            <SimpleView rooms={rooms} headingRef={keepHeading} focusHeading={focusHeading} />
          </div>
          <aside aria-label="This week and milestones" className="home-column">
            <NextFewDays plants={plants} />
            <Milestones hasPlants={plants.length > 0} {...milestoneProps} />
          </aside>
        </div>
      </>
    )
  }

  return (
    <SpaceActionsProvider listsArchived={!isHouse}>
      <div className={`flex flex-col flex-1 gap-6 p-6 ${isHouse ? 'min-h-0' : ''}`}>{renderBody()}</div>
    </SpaceActionsProvider>
  )
}
