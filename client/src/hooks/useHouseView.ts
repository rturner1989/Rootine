import { useQueryClient } from '@tanstack/react-query'
import { type RefObject, useEffect, useEffectEvent, useRef, useState } from 'react'
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom'
import type { Plant } from '../types/plant'
import { isFocusWaitingIn } from '../utils/focus'
import {
  FROM_HOUSE,
  HOUSE_VIEW,
  type HouseView,
  isFromHouse,
  judgeView,
  readView,
  viewPath,
  viewsMatch,
} from '../utils/house/view'
import { plantQuery } from './usePlants'

// isHouse: the house is Home's view on screen. hasDrawn: it has drawn its first
// frame. A plant is only judged, and shown, once it has; a room as soon as the
// rooms are known, as the drawing needs it before that frame. roomIds is null
// until then, and while the house is opening. isPresent: false while Home slides
// out, when the address is already the next page's, so the view it had is kept.
type Options = {
  isHouse: boolean
  hasDrawn: boolean
  isPresent: boolean
  plants: Plant[]
  roomIds: number[] | null
}

// asked: what the address says, before it is judged, so the house can keep a
// plant drawn while it comes forward, and a load can wait in the right shape.
// openerRef: what opened the view, for useHouseFocus to return to.
export type HouseViewControl = {
  view: HouseView
  asked: HouseView
  openerRef: RefObject<HTMLElement | null>
  openView: (view: HouseView) => void
  enter: (roomId: number) => void
  stepTo: (roomId: number) => void
  closeView: () => void
}

// What stands in front of the house, as the address says (house doc §11, step 5;
// room level doc §6.1). Opening pushes a history entry. Closing goes back when
// the entry before is the house it was opened from, else replaces the address,
// so a reload or a pasted address never leads out of Home. For a plant that is
// an entry this visit pushed; for a room it is a mark kept with the entry, which
// outlasts a trip to a plant's page. An address naming nothing real is replaced.
export function useHouseView({ isHouse, hasDrawn, isPresent, plants, roomIds }: Options): HouseViewControl {
  const location = useLocation()
  const navigate = useNavigate()
  const navigationType = useNavigationType()
  const queryClient = useQueryClient()
  const current = readView(location.pathname)
  const [held, setHeld] = useState(current)
  if (isPresent && !viewsMatch(held, current)) setHeld(current)
  const asked = isPresent ? current : held
  const isReady = isHouse && roomIds !== null && (asked.kind !== 'plant' || hasDrawn)
  const view = isReady ? judgeView(asked, plants, roomIds) : HOUSE_VIEW
  const pushedKeysRef = useRef(new Set<string>())
  const isPushingRef = useRef(false)
  const closingKeyRef = useRef<string | null>(null)
  const openerRef = useRef<HTMLElement | null>(null)
  // What the house showed at the navigation before; null when it wasn't on screen.
  const settledRef = useRef<HouseView | null>(null)

  function goTo(next: HouseView, replace: boolean) {
    const state = next.kind === 'room' && !replace ? FROM_HOUSE : null
    navigate(viewPath(next), { replace, state })
  }

  function openView(next: HouseView) {
    // The address already asks for it (pressed again before the house has
    // drawn): one history entry is enough.
    if (viewsMatch(asked, next)) return

    // A click in the drawing leaves focus on the page, which is no opener: the
    // plant's button takes focus on the way back instead.
    if (view.kind === 'house')
      openerRef.current = isFocusWaitingIn() ? null : (document.activeElement as HTMLElement | null)
    isPushingRef.current = next.kind === 'plant'
    if (next.kind === 'plant') queryClient.prefetchQuery(plantQuery(next.plantId))
    goTo(next, false)
  }

  // By the wheel or a key: nothing on the page opened it, so the way out ends on
  // the name of the last room seen.
  function enter(roomId: number) {
    openView({ kind: 'room', roomId })
    openerRef.current = null
  }

  // From the open room to another: one entry for the whole walk, still marked with
  // where it was opened from.
  function stepTo(roomId: number) {
    const next: HouseView = { kind: 'room', roomId }
    if (viewsMatch(asked, next)) return

    openerRef.current = null
    navigate(viewPath(next), { replace: true, state: location.state })
  }

  function closeView() {
    // A second click on a fading back chip closes nothing more.
    if (closingKeyRef.current === location.key) return

    closingKeyRef.current = location.key
    const isOpenedHere = asked.kind === 'room' ? isFromHouse(location.state) : pushedKeysRef.current.has(location.key)
    if (isOpenedHere) {
      navigate(-1)
      return
    }
    goTo(HOUSE_VIEW, true)
  }

  // One decision for each address on the house, so nothing replaces an entry twice.
  const settleAddress = useEffectEvent(() => {
    if (!isHouse) settledRef.current = null
    if (!isPresent || !isReady) return

    const before = settledRef.current
    if (viewsMatch(asked, view)) {
      settledRef.current = view
      const path = viewPath(view)
      // From search, which navigates with no mark.
      const isJustAdded = navigationType === 'PUSH' && view.kind === 'room' && !isFromHouse(location.state)
      // /spaces/kitchen, which names nothing, or /spaces/3/.
      const isUntidy = path !== location.pathname
      if (isJustAdded && before?.kind === 'house') navigate(path, { replace: true, state: FROM_HOUSE })
      else if (isUntidy) navigate(path, { replace: true, state: location.state })
      return
    }

    // The room on show has gone (archived, deleted, perhaps in another tab):
    // leave as the back chip does. Nothing on the house stands for it now.
    if (before?.kind === 'room' && viewsMatch(asked, before)) {
      openerRef.current = null
      closeView()
      return
    }
    settledRef.current = view
    goTo(view, true)
  })

  // The entry an open just pushed, so closing it can go back to the one before.
  // Reaching a closed entry again (by Forward) lets it close again.
  useEffect(() => {
    if (closingKeyRef.current === location.key) closingKeyRef.current = null
    if (!isPushingRef.current) return

    isPushingRef.current = false
    pushedKeysRef.current.add(location.key)
  }, [location.key])

  // biome-ignore lint/correctness/useExhaustiveDependencies: what is read is the address and the data at the time; these are the triggers
  useEffect(() => settleAddress(), [isReady, location.key, plants, roomIds?.join()])

  // Opening a plant by its address (a reload) fetches its page ahead too.
  const shownPlantId = view.kind === 'plant' ? view.plantId : null
  useEffect(() => {
    if (shownPlantId !== null) queryClient.prefetchQuery(plantQuery(shownPlantId))
  }, [shownPlantId, queryClient])

  return { view, asked, openerRef, openView, enter, stepTo, closeView }
}
