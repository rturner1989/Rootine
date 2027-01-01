import { AnimatePresence, motion, useIsPresent, useReducedMotionConfig } from 'motion/react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import House, { loadHouse } from '../components/House'
import Headline from '../components/home/Headline'
import HomeFailed from '../components/home/HomeFailed'
import HomeSkeleton from '../components/home/HomeSkeleton'
import HouseSkeleton from '../components/home/HouseSkeleton'
import Milestones from '../components/home/Milestones'
import NextFewDays from '../components/home/NextFewDays'
import NoRooms from '../components/home/NoRooms'
import ShutHouse from '../components/home/ShutHouse'
import SimpleView from '../components/home/SimpleView'
import StandInNotice from '../components/home/StandInNotice'
import Swap from '../components/home/Swap'
import DetailsColumn from '../components/house/DetailsColumn'
import QuickLook from '../components/house/QuickLook'
import RoomDetails from '../components/house/RoomDetails'
import RoomLevel from '../components/house/RoomLevel'
import ArchivedSpacesDialog from '../components/spaces/ArchivedSpacesDialog'
import Skeleton from '../components/ui/Skeleton'
import { PlantActionsProvider } from '../context/PlantActionsContext'
import { SpaceActionsProvider } from '../context/SpaceActionsContext'
import { useAchievements } from '../hooks/useAchievements'
import { useAddedRoom } from '../hooks/useAddedRoom'
import { useHomeSwitch } from '../hooks/useHomeSwitch'
import { useHouseFocus } from '../hooks/useHouseFocus'
import { useHouseRetry } from '../hooks/useHouseRetry'
import { useHouseStanding } from '../hooks/useHouseStanding'
import { useHouseSteps } from '../hooks/useHouseSteps'
import { useHouseView } from '../hooks/useHouseView'
import { useLevelKeys } from '../hooks/useLevelKeys'
import { useLevelWheel } from '../hooks/useLevelWheel'
import { usePlants } from '../hooks/usePlants'
import { useSpaces } from '../hooks/useSpaces'
import { useVisit } from '../hooks/useVisit'
import type { Plant } from '../types/plant'
import { isFocusLostOrIn } from '../utils/focus'
import { pickedMilestone } from '../utils/home/milestones'
import { type HomeRoom, homeRooms } from '../utils/home/rooms'
import { withoutView } from '../utils/home/view'
import { LEFT_BLOCK_CSS, RAIL_PX } from '../utils/house/layout'
import { type HouseRoom, houseRooms, inHouseOrder } from '../utils/house/rooms'
import { isShut } from '../utils/house/standing'
import { type Direction, type Level, moveFor } from '../utils/house/stepping'
import { isFromHouse } from '../utils/house/view'
import { keepNewest } from '../utils/keepElement'
import { DURATION, FADE } from '../utils/motion'

export default function Home() {
  const { data: plants, isPending: plantsPending, refetch: refetchPlants } = usePlants()
  const { data: spaces, isPending: spacesPending, refetch: refetchSpaces } = useSpaces()
  const milestones = useAchievements()
  const cardsRef = useRef<HTMLDivElement>(null)
  const [cardsWidth, setCardsWidth] = useState(0)
  // The page heading, drawn by the headline or beside the shut house. As one
  // fades out the other is already there.
  const headingRef = useRef<HTMLHeadingElement>(null)
  const keepHeading = (heading: HTMLHeadingElement | null) => keepNewest(headingRef, heading)
  const focusHeading = () => headingRef.current?.focus()
  const noticeRef = useRef<HTMLDivElement>(null)
  const { view: homeView, standIn } = useHomeSwitch({ noticeRef, focusHeading })
  const isHouse = homeView === 'house'
  const { isTryingHouse, failHouse, tryHouse, restoreHouse } = useVisit()
  useHouseRetry(loadHouse)
  // The plant and room name buttons on the house, which focus returns to, and the
  // details columns in front of it, which it leaves (one may still be fading out).
  const plantButtons = useRef(new Map<number, HTMLElement>())
  const roomButtons = useRef(new Map<number, HTMLElement>())
  const detailsColumns = useRef(new Set<HTMLElement>())
  const roomHeadingRef = useRef<HTMLHeadingElement>(null)
  const houseRegionRef = useRef<HTMLDivElement>(null)
  const location = useLocation()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  // The navigations whose room (space_id) has been gone to. Here, above both
  // views, so neither changing view nor Back from a quick look goes there again.
  const arrivals = useRef(new Set<string>())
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

  const rooms = plants && spaces && isReady ? homeRooms(spaces, plants) : null
  const isPresent = useIsPresent()
  // Not isLoading: a first load paused offline is pending without fetching.
  const hasFailed = !rooms && !plantsPending && !spacesPending && !(plants && spaces)
  const roomCount = rooms ? rooms.length : null
  // From the shut house, where a room restored is a first room, or from the rail.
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
  const hasDrawn = standing === 'open' && drawn === 'house'
  // A room asked for on the way in (from search, or by the address signed in to)
  // waits for the house to finish opening.
  const isOpeningUp = rooms !== null && rooms.length > 0 && standing !== 'open'
  const roomIds = spaces && rooms && !isOpeningUp ? inHouseOrder(spaces).map(({ id }) => id) : null
  const houseView = useHouseView({
    isHouse,
    isPresent,
    hasDrawn,
    plants: plants ?? [],
    roomIds,
  })
  const steps = useHouseSteps({ view: houseView.view, isHouse, hasDrawn, isReducedMotion })
  const { stageView, detailsView, isHouseSettled } = steps
  useHouseFocus({
    view: houseView.view,
    openerRef: houseView.openerRef,
    isHouseSettled,
    plantButtons,
    roomButtons,
    detailsColumns,
    focusHeading,
  })

  // Where a step of the wheel or an arrow key starts from: by the address, which
  // the drawing and the details follow.
  function level(): Level {
    const { view } = houseView
    if (!isHouse || !hasDrawn || !roomIds || view.kind === 'plant') return { kind: 'closed' }
    return view.kind === 'house' ? { kind: 'house' } : { kind: 'room', index: roomIds.indexOf(view.roomId) }
  }

  function turn(direction: Direction) {
    const from = level()
    const move = moveFor(from, direction, roomIds?.length ?? 0)
    if (move.kind === 'nothing' || !roomIds) return

    if (move.kind === 'leave') houseView.closeView()
    else if (from.kind === 'house') houseView.enter(roomIds[move.index])
    else houseView.stepTo(roomIds[move.index])
  }

  useLevelWheel(houseRegionRef, isHouse, turn)
  useLevelKeys(houseRegionRef, {
    isOpen: houseView.view.kind !== 'house',
    onLeave: houseView.closeView,
    onTurn: turn,
  })
  useAddedRoom({ isRoomOpen: houseView.view.kind === 'room', roomIds, onAdded: houseView.stepTo })
  // The plant forward stays drawn in its room until the stage has brought it
  // home, even once the address no longer asks for it.
  const [keptPlantId, setKeptPlantId] = useState<number | null>(null)
  const wantedPlantId = houseView.asked.kind === 'plant' ? houseView.asked.plantId : null
  if (isHouse && wantedPlantId !== null && wantedPlantId !== keptPlantId) setKeptPlantId(wantedPlantId)
  if (!isHouse && keptPlantId !== null) setKeptPlantId(null)
  // Back before the stage was sent forward: no plant will come home, so the one
  // kept drawn for its visit goes now, before focus is placed.
  if (wantedPlantId === null && keptPlantId !== null && isHouseSettled) setKeptPlantId(null)
  // Whether this Home has had anything on screen yet. Until then an address
  // naming a room waits in the room's own shape, and the room, once there,
  // leaves focus on the page.
  const [hasShown, setHasShown] = useState(false)
  const shownRoomId = detailsView.kind === 'room' ? detailsView.roomId : null
  const isRoomShown = shownRoomId !== null
  // The plant pointed at in an opened room, on its tile or in the drawing. Each
  // side lets go only of its own, as one can say so after the other has taken over.
  const [litPlantId, setLitPlantId] = useState<number | null>(null)
  const [litInRoomId, setLitInRoomId] = useState(shownRoomId)
  if (litInRoomId !== shownRoomId) {
    setLitInRoomId(shownRoomId)
    setLitPlantId(null)
  }
  const isShowing = rooms !== null && (!isHouse || standing !== 'open' || isRoomShown || (hasDrawn && isHouseSettled))
  useEffect(() => {
    if (isShowing) setHasShown(true)
  }, [isShowing])
  const isRoomComing = (standing === 'loading' ? houseView.asked : houseView.view).kind === 'room'
  const isRoomLoading = isHouse && isRoomComing && !hasShown && !isRoomShown
  const isDisplayHidden = steps.isDisplayHidden || isRoomLoading
  const [titleHeight, setTitleHeight] = useState(0)
  const titleRef = useRef<HTMLDivElement>(null)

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

  // The picture stands in until the drawing has faded in over it.
  useEffect(() => {
    if (drawn === 'nothing') return

    const covered = setTimeout(() => setHasModel(true), DURATION.large * 1000)
    return () => clearTimeout(covered)
  }, [drawn])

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
    restoreHouse()
  }

  // For a room that went with the control that had focus: an open room's own name
  // while one is open, as the headline is away.
  function focusPageHeading() {
    if (isRoomShown) roomHeadingRef.current?.focus({ preventScroll: true })
    else focusHeading()
  }

  function lightPlant(plantId: number, isLit: boolean) {
    setLitPlantId((current) => {
      if (isLit) return plantId
      return current === plantId ? null : current
    })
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
    const openRoomId = stageView.kind === 'room' ? stageView.roomId : null
    const shownRooms =
      rooms && plants && spaces ? houseRooms(spaces, plants, { keepPlantId: keptPlantId, openRoomId }) : null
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

    // Drawn here, so held in sight as the views change places.
    const isShared = !isDisplayHidden && !isAlone
    const stage = isLoading ? 'loading' : 'loaded'
    // Someone arriving sees it beside the cards on their way; otherwise it is alone.
    const shutLeft = isArrival ? cardsWidth : 0
    const beside = besideShut()
    const isWaitingForRooms = !isStillShut && standing !== 'opening' && drawn !== 'house'

    return (
      <div ref={houseRegionRef} className="relative flex flex-1 min-h-0 flex-col">
        {isRoomLoading && <Skeleton.Status label="Loading this room's plants…" />}
        {isLoading && !isRoomLoading && <Skeleton.Status label="Opening the house…" />}
        <div
          ref={titleRef}
          inert={isDisplayHidden}
          className={`relative z-10 pointer-events-none transition-opacity duration-standard ease-enter ${isDisplayHidden ? 'opacity-0' : ''} ${isShared ? 'home-title' : ''}`}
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
            <div ref={cardsRef} className={`-my-4 -ml-4 ${isShared ? 'home-cards' : ''}`}>
              <Swap name={isAlone ? null : stage}>
                <aside
                  aria-label="This week and milestones"
                  aria-hidden={isLoading || undefined}
                  className="home-column flex-1 min-h-0 !max-h-none !static !m-0"
                >
                  {renderCards()}
                </aside>
              </Swap>
            </div>
          </div>
        </div>
        <AnimatePresence initial={false}>
          {isRoomLoading && (
            <motion.div key="room" {...FADE} className="absolute inset-0">
              <div className="absolute left-0 top-11" style={{ width: RAIL_PX }}>
                <HouseSkeleton.Rail />
              </div>
              <div className="absolute inset-y-0 right-0" style={{ left: LEFT_BLOCK_CSS }}>
                <HouseSkeleton.RoomDetails />
              </div>
            </motion.div>
          )}
          {isWaitingForRooms && !isRoomLoading && (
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
          areTagsShown={isRoomShown}
          litPlantId={litPlantId}
          onLightPlant={lightPlant}
          onFailed={failHouse}
          onFocusHeading={focusPageHeading}
          plantButtons={plantButtons}
          roomButtons={roomButtons}
          arrivals={arrivals}
          view={stageView}
          onOpenView={houseView.openView}
          onCloseView={houseView.closeView}
          onDrawn={setDrawn}
          onOpened={onOpened}
          onRoomArrived={() => {
            setKeptPlantId(wantedPlantId)
            steps.onRoomArrived()
          }}
          onHouseWhole={() => {
            setKeptPlantId(wantedPlantId)
            steps.onHouseWhole()
          }}
        />
        <AnimatePresence>{plants && rooms && shownRooms && renderDetails(plants, rooms, shownRooms)}</AnimatePresence>
        <ArchivedSpacesDialog open={isArchivedOpen} onClose={() => setIsArchivedOpen(false)} />
      </div>
    )
  }

  function keepColumn(column: HTMLDivElement | null) {
    if (!column) return
    detailsColumns.current.add(column)
    return () => {
      detailsColumns.current.delete(column)
    }
  }

  function renderDetails(allPlants: Plant[], allRooms: HomeRoom[], drawnRooms: HouseRoom[]) {
    if (detailsView.kind === 'house') return null

    if (detailsView.kind === 'room') {
      const room = allRooms.find(({ space }) => space.id === detailsView.roomId)
      if (!room) return null

      return (
        <RoomLevel
          ref={keepColumn}
          key="room"
          rooms={drawnRooms}
          openRoomId={room.space.id}
          headingRef={roomHeadingRef}
          takesFocus={hasShown}
          onStep={houseView.stepTo}
          onLeave={houseView.closeView}
          onOpenArchived={() => setIsArchivedOpen(true)}
        >
          <RoomDetails room={room} headingRef={roomHeadingRef} litPlantId={litPlantId} onLight={lightPlant} />
        </RoomLevel>
      )
    }

    const plant = allPlants.find(({ id }) => id === detailsView.plantId)
    if (!plant) return null

    return (
      <DetailsColumn ref={keepColumn} key={`plant-${plant.id}`} label={plant.nickname} onClose={houseView.closeView}>
        <QuickLook plant={plant} />
      </DetailsColumn>
    )
  }

  // Back to what the list was asked for from, or the house with the same room.
  function leaveList() {
    if (isFromHouse(location.state)) navigate(-1)
    else setSearchParams(withoutView(searchParams), { replace: true })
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
        {rooms.length > 0 && (
          <div className="home-title">
            <Headline rooms={rooms} headingRef={keepHeading} />
          </div>
        )}
        <div className="flex items-start gap-7">
          <div className="flex-1 min-w-0">
            <SimpleView
              notice={
                standIn && (
                  <StandInNotice
                    ref={noticeRef}
                    reason={standIn}
                    isTrying={isTryingHouse}
                    onTry={tryHouse}
                    onBack={leaveList}
                  />
                )
              }
              arrivals={arrivals}
              rooms={rooms}
              headingRef={keepHeading}
              focusHeading={focusHeading}
            />
          </div>
          <aside aria-label="This week and milestones" className="home-column home-cards">
            <NextFewDays plants={plants} />
            <Milestones hasPlants={plants.length > 0} {...milestoneProps} />
          </aside>
        </div>
      </>
    )
  }

  return (
    <SpaceActionsProvider view={homeView === 'house' ? 'house' : 'simple'}>
      <PlantActionsProvider>
        <div
          key={homeView}
          className={`flex flex-col flex-1 gap-6 p-6 ${isHouse ? 'home-house min-h-0' : 'home-list'}`}
        >
          {renderBody()}
        </div>
      </PlantActionsProvider>
    </SpaceActionsProvider>
  )
}
