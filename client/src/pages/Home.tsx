import { AnimatePresence, useIsPresent, useReducedMotionConfig } from 'motion/react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import House, { preloadStage } from '../components/House'
import Headline from '../components/home/Headline'
import HomeSkeleton from '../components/home/HomeSkeleton'
import Milestones from '../components/home/Milestones'
import NextFewDays from '../components/home/NextFewDays'
import SimpleView from '../components/home/SimpleView'
import DetailsColumn from '../components/house/DetailsColumn'
import QuickLook from '../components/house/QuickLook'
import DeleteSpaceDialog from '../components/spaces/DeleteSpaceDialog'
import SpaceFormDialog from '../components/spaces/SpaceFormDialog'
import Action from '../components/ui/Action'
import ErrorState from '../components/ui/errors/ErrorState'
import { useToast } from '../context/ToastContext'
import { ValidationError } from '../errors/ValidationError'
import { useAchievements } from '../hooks/useAchievements'
import { useDialogTarget } from '../hooks/useDialogTarget'
import { useHouseView } from '../hooks/useHouseView'
import { usePlants } from '../hooks/usePlants'
import { useRoomChanges } from '../hooks/useRoomChanges'
import { useArchiveSpace, useSpaces, useUpdateSpace } from '../hooks/useSpaces'
import type { Plant } from '../types/plant'
import type { Space } from '../types/space'
import { attempt } from '../utils/attempt'
import { isFocusWaitingIn } from '../utils/focus'
import { pickedMilestone } from '../utils/home/milestones'
import { homeRooms } from '../utils/home/rooms'
import { houseRooms } from '../utils/house/rooms'
import { HOUSE_VIEW, type HouseView } from '../utils/house/view'
import { DURATION } from '../utils/motion'
import { formatSpaceName } from '../utils/spaceIcons'

type SpaceDialog = { kind: 'edit-space' | 'delete-space'; space: Space }

export default function Home() {
  const { data: plants, isPending: plantsPending, refetch: refetchPlants } = usePlants()
  const { data: spaces, isPending: spacesPending, refetch: refetchSpaces } = useSpaces()
  const milestones = useAchievements()
  const [searchParams] = useSearchParams()
  const location = useLocation()
  const [hasHouseFailed, setHasHouseFailed] = useState(false)
  const cardsRef = useRef<HTMLElement>(null)
  const [cardsWidth, setCardsWidth] = useState(0)
  const toast = useToast()
  const updateSpace = useUpdateSpace()
  const archiveSpace = useArchiveSpace()
  // The page heading, drawn by the headline or by the empty Simple view.
  const headingRef = useRef<HTMLHeadingElement>(null)
  const focusHeading = () => headingRef.current?.focus()
  // The plant buttons on the house and the details columns in front of it (the
  // last one may still be fading out), which focus returns to and leaves from.
  const plantButtons = useRef(new Map<number, HTMLElement>())
  const detailsColumns = useRef(new Set<HTMLElement>())
  const spaceDialog = useDialogTarget<SpaceDialog>()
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
  const [wantsHouse, setWantsHouse] = useState(searchParams.get('view') === 'house')
  const asksForHouse = searchParams.get('view') === 'house'
  if (isPresent && asksForHouse !== wantsHouse) setWantsHouse(asksForHouse)
  const isHouse = wantsHouse && !hasHouseFailed && Boolean(rooms?.length)
  const [hasHouseDrawn, setHasHouseDrawn] = useState(false)
  if (!isHouse && hasHouseDrawn) setHasHouseDrawn(false)
  const isReducedMotion = useReducedMotionConfig() ?? false
  const [stageView, setStageView] = useState<HouseView>(HOUSE_VIEW)
  // The plant whose details may show: set once its move has finished, so a
  // second plant's details never show before their own move.
  const [detailsPlantId, setDetailsPlantId] = useState<number | null>(null)
  const [isHeroAway, setIsHeroAway] = useState(false)
  const houseView = useHouseView({
    isReady: isHouse && hasHouseDrawn,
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

    const title = titleRef.current
    const measure = () => {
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

  // Archiving or deleting the last room from the house swaps it for the empty
  // Simple view, which takes the focused control with the house; the house's
  // own rule never runs, so Home sends focus to the new heading.
  useRoomChanges(rooms?.map((room) => room.space.id) ?? [], ({ removed }) => {
    if (!wantsHouse || removed.length === 0 || rooms?.length !== 0) return

    if (isFocusWaitingIn()) focusHeading()
  })

  // The skip link changes only the query string, which the layout's focus move
  // ignores, so Home puts focus on its heading itself.
  useEffect(() => {
    const state = location.state as { focusHeading?: boolean } | null
    if (state?.focusHeading) headingRef.current?.focus()
  }, [location.state])

  // Awaited, not mutate's callbacks: those run only for the latest call, so
  // archiving a second room would drop what the server said about the first.
  // The house lists no archived spaces, so its toast doesn't point at them;
  // Restore is on the Simple view until the room level brings them here.
  async function archive(space: Space): Promise<void> {
    const displayName = formatSpaceName(space.name)
    const failure = await attempt(() => archiveSpace.mutateAsync(space.id))
    if (failure) {
      const refusal = failure.error instanceof ValidationError ? failure.error.message : null
      toast.error(refusal ?? `Couldn't archive ${displayName}`)
      return
    }
    if (isHouse) {
      toast.success(`${displayName} archived`, { meta: 'Its history is kept.' })
      return
    }
    toast.success(`${displayName} archived`, {
      meta: 'Its history is kept. Restore it from Archived spaces, under the rooms.',
    })
  }

  const spaceActions = {
    onEditSpace: (space: Space) => spaceDialog.open({ kind: 'edit-space', space }),
    onArchiveSpace: archive,
    onDeleteSpace: (space: Space) => spaceDialog.open({ kind: 'delete-space', space }),
  }

  function renderHouse(ready: {
    rooms: NonNullable<typeof rooms>
    plants: NonNullable<typeof plants>
    spaces: NonNullable<typeof spaces>
  }) {
    const shownRooms = houseRooms(ready.spaces, ready.plants, keptPlantId)
    const drawnPlants = new Map(
      shownRooms.flatMap((room) => room.plants.map(({ id, plant }) => [id, plant.nickname] as const)),
    )
    const pickedPlantId = pickedMilestone(milestones.data ?? [], medalPick.id)?.plant_id ?? null
    const dotPlantId = pickedPlantId !== null && drawnPlants.has(pickedPlantId) ? pickedPlantId : null

    return (
      <div className="relative flex flex-1 min-h-0 flex-col">
        <div
          ref={titleRef}
          inert={isDisplayHidden}
          className={`relative z-10 pb-6 pointer-events-none transition-opacity duration-standard ease-enter ${isDisplayHidden ? 'opacity-0' : ''}`}
        >
          <Headline rooms={ready.rooms} hasAddSpace={false} headingRef={headingRef} />
        </div>
        <div className="relative z-10 flex-1 min-h-0 pointer-events-none">
          <div
            inert={isDisplayHidden}
            className={`pointer-events-auto absolute inset-y-0 left-0 flex transition-opacity duration-standard ease-enter ${isDisplayHidden ? 'opacity-0' : ''}`}
          >
            <aside ref={cardsRef} aria-label="This week and milestones" className="home-column !max-h-full !static">
              <NextFewDays plants={ready.plants} onOpen={(plantId) => houseView.openView({ kind: 'plant', plantId })} />
              <Milestones hasPlants={ready.plants.length > 0} drawnPlants={drawnPlants} {...milestoneProps} />
            </aside>
          </div>
        </div>
        <House
          rooms={shownRooms}
          dotPlantId={dotPlantId}
          dotPulse={medalPick.count}
          clearLeft={cardsWidth}
          clearTop={titleHeight}
          isDisplayHidden={isDisplayHidden}
          onFailed={() => setHasHouseFailed(true)}
          onFocusHeading={focusHeading}
          plantButtons={plantButtons}
          {...spaceActions}
          view={stageView}
          onOpenView={houseView.openView}
          onCloseView={houseView.closeView}
          onFirstFrame={() => setHasHouseDrawn(true)}
          onHeroHome={() => {
            setKeptPlantId(wantedPlantId)
            setIsHeroAway(false)
          }}
        />
        <AnimatePresence>{renderDetails(ready.plants)}</AnimatePresence>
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
    if (plants && spaces && rooms) {
      if (isHouse) return renderHouse({ rooms, plants, spaces })

      return (
        <>
          {rooms.length > 0 && <Headline rooms={rooms} headingRef={headingRef} />}
          <div className="flex items-start gap-7">
            <div className="flex-1 min-w-0">
              <SimpleView rooms={rooms} headingRef={headingRef} focusHeading={focusHeading} {...spaceActions} />
            </div>
            <aside aria-label="This week and milestones" className="home-column">
              <NextFewDays plants={plants} />
              <Milestones hasPlants={plants.length > 0} {...milestoneProps} />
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

  // Nothing until a room's dialog is first opened; after that the dialog keeps
  // its room through its closing animation.
  function renderSpaceDialogs() {
    const { dialog } = spaceDialog
    if (!dialog) return null

    return (
      <>
        <SpaceFormDialog
          key={`edit-space-${dialog.key}`}
          open={dialog.kind === 'edit-space' && dialog.isOpen}
          onClose={spaceDialog.close}
          onEdit={async (id, payload) => {
            await updateSpace.mutateAsync({ id, ...payload })
          }}
          space={dialog.space}
          existingNames={new Set(spaces?.map((space) => space.name))}
        />
        <DeleteSpaceDialog
          key={`delete-space-${dialog.key}`}
          space={dialog.space}
          open={dialog.kind === 'delete-space' && dialog.isOpen}
          onClose={spaceDialog.close}
        />
      </>
    )
  }

  return (
    <div className={`flex flex-col flex-1 gap-6 p-6 ${isHouse ? 'min-h-0' : ''}`}>
      {renderBody()}
      {renderSpaceDialogs()}
    </div>
  )
}
