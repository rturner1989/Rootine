import { useEffect, useState } from 'react'
import { HOUSE_VIEW, type HouseView, viewKey, viewsMatch } from '../utils/house/view'
import { DURATION } from '../utils/motion'

type Options = {
  view: HouseView
  isHouse: boolean
  hasDrawn: boolean
  isReducedMotion: boolean
}

// stageView: what the drawing is told to show. detailsView: whose details may
// show. isDisplayHidden: the title, cards, labels and move buttons are away.
// isHouseSettled: the whole house is back, and they with it.
export type HouseSteps = {
  stageView: HouseView
  detailsView: HouseView
  isDisplayHidden: boolean
  isHouseSettled: boolean
  onRoomArrived: () => void
  onHouseWhole: () => void
}

// A plant coming forward, and a room opening, run in three steps:
//
//   1. the display elements leave, and the house holds still
//   2. the drawing moves
//   3. the details arrive
//
// Back runs the other way, and the display elements return once the stage says
// the house is whole. A view that takes another's place skips the first step:
// they are away already. So does a load, whose first frame is the view itself.
// From one room's details to another's nothing waits: they change as the drawing
// sets off.
export function useHouseSteps({ view, isHouse, hasDrawn, isReducedMotion }: Options): HouseSteps {
  const [stageView, setStageView] = useState<HouseView>(HOUSE_VIEW)
  const [isAway, setIsAway] = useState(false)
  // Set once the move has finished, so one plant's details never show before
  // their own move, nor a room's before it stands alone.
  const [readyPlantId, setReadyPlantId] = useState<number | null>(null)
  const [isRoomOpen, setIsRoomOpen] = useState(false)

  function sendStage(next: HouseView) {
    setStageView(next)
    if (next.kind !== 'room' || stageView.kind !== 'room') setIsRoomOpen(false)
    if (next.kind !== 'house') setIsAway(true)
  }

  // Without the house (another page, the Simple view, a failed drawing), or back
  // on it before its first frame, no stage will report anything home, so the
  // sequence starts over.
  const hasNoReport = !isHouse || (!hasDrawn && view.kind === 'house')
  if (hasNoReport && (isAway || readyPlantId !== null || isRoomOpen || stageView.kind !== 'house')) {
    setIsAway(false)
    setReadyPlantId(null)
    sendStage(HOUSE_VIEW)
  }
  if (isHouse && !hasDrawn && view.kind === 'room' && !viewsMatch(stageView, view)) sendStage(view)

  const shownKey = viewKey(view)

  // biome-ignore lint/correctness/useExhaustiveDependencies: the view's change is the trigger
  useEffect(() => {
    setReadyPlantId(null)
    if (viewsMatch(stageView, view)) {
      if (view.kind === 'plant') setReadyPlantId(view.plantId)
      return
    }

    const toMs = isReducedMotion ? 0 : 1000
    const isTakingOver = view.kind !== 'house' && stageView.kind !== 'house'
    const stageAfter = isTakingOver ? 0 : DURATION.standard
    const toStage = setTimeout(() => sendStage(view), stageAfter * toMs)
    if (view.kind !== 'plant') return () => clearTimeout(toStage)

    // Out and in again through a fade, or forward from its place on the house.
    const moveLasts = isTakingOver ? DURATION.large * 2 : DURATION.expressive
    const toDetails = setTimeout(() => setReadyPlantId(view.plantId), (stageAfter + moveLasts) * toMs)
    return () => {
      clearTimeout(toStage)
      clearTimeout(toDetails)
    }
  }, [shownKey])

  // Only the first: each step between rooms reports one too, and a set to the value
  // it already has can be replayed by React over a later one.
  function onRoomArrived() {
    if (!isRoomOpen) setIsRoomOpen(true)
  }

  const isPlantReady = view.kind === 'plant' && readyPlantId === view.plantId
  const isRoomReady = view.kind === 'room' && isRoomOpen
  const detailsView = isPlantReady || isRoomReady ? view : HOUSE_VIEW
  return {
    stageView,
    detailsView,
    isDisplayHidden: view.kind !== 'house' || stageView.kind !== 'house' || isAway,
    isHouseSettled: stageView.kind === 'house' && !isAway,
    onRoomArrived,
    onHouseWhole: () => setIsAway(false),
  }
}
