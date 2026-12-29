import { useQueryClient } from '@tanstack/react-query'
import { type RefObject, useEffect, useEffectEvent, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import type { Plant } from '../types/plant'
import { isFocusWaitingIn } from '../utils/focus'
import { HOUSE_VIEW, type HouseView, judgeView, readView, viewSearch } from '../utils/house/view'
import { plantQuery } from './usePlants'

// isReady: the house is showing and has drawn its first frame; a view is only
// judged, and shown, once it has. isPresent: false while Home slides out, when
// the address is already the next page's, so the view it had is kept.
// plantButtons and detailsColumns: the plant buttons drawn on the house, and
// every details column on the page (one may still be fading out as the next
// arrives), which focus returns to and leaves from. isHouseSettled: false
// until the stage is back on the house and the plant is home, when the plant
// buttons are usable again; focus returns only then.
type Options = {
  isReady: boolean
  isPresent: boolean
  plants: Plant[]
  plantButtons: RefObject<Map<number, HTMLElement>>
  detailsColumns: RefObject<Set<HTMLElement>>
  focusHeading: () => void
  isHouseSettled: boolean
}

// wantedPlantId: the plant the address asks for, before it is judged, so the
// house can keep it drawn while it comes forward.
export type HouseViewControl = {
  view: HouseView
  wantedPlantId: number | null
  openView: (view: HouseView) => void
  closeView: () => void
}

function viewsMatch(first: HouseView, second: HouseView): boolean {
  return viewSearch(new URLSearchParams(), first).toString() === viewSearch(new URLSearchParams(), second).toString()
}

// What stands in front of the house, as the address says (house doc §11, step 5):
// opening pushes a history entry and drops space_id; closing goes back when the
// entry on show is one this visit pushed, else replaces the address, so a
// reload or a pasted address never leaves a step behind. An address naming
// nothing real is replaced once the plants have loaded and the house has drawn. Focus returns
// to what opened a view, else to its plant's button, else to the heading.
export function useHouseView({
  isReady,
  isPresent,
  plants,
  plantButtons,
  detailsColumns,
  focusHeading,
  isHouseSettled,
}: Options): HouseViewControl {
  const [searchParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [heldSearch, setHeldSearch] = useState(searchParams.toString())
  if (isPresent && heldSearch !== searchParams.toString()) setHeldSearch(searchParams.toString())
  const asked = readView(new URLSearchParams(heldSearch))
  const view = isReady ? judgeView(asked, plants) : HOUSE_VIEW
  const viewKey = viewSearch(new URLSearchParams(), view).toString()
  const pushedKeysRef = useRef(new Set<string>())
  const isPushingRef = useRef(false)
  const closingKeyRef = useRef<string | null>(null)
  const openerRef = useRef<HTMLElement | null>(null)
  const lastPlantIdRef = useRef<number | null>(null)
  const shownBeforeRef = useRef<HouseView>(HOUSE_VIEW)

  function goTo(next: HouseView, replace: boolean) {
    navigate({ search: viewSearch(searchParams, next).toString() }, { replace })
  }

  function openView(next: HouseView) {
    // The address already asks for it (pressed again before the house has
    // drawn): one history entry is enough.
    if (viewsMatch(asked, next)) return

    // A click in the drawing leaves focus on the page, which is no opener: the
    // plant's button takes focus on the way back instead.
    if (view.kind === 'house')
      openerRef.current = isFocusWaitingIn() ? null : (document.activeElement as HTMLElement | null)
    isPushingRef.current = true
    if (next.kind === 'plant') queryClient.prefetchQuery(plantQuery(next.plantId))
    goTo(next, false)
  }

  function closeView() {
    // A second click on a fading back chip closes nothing more.
    if (closingKeyRef.current === location.key) return

    closingKeyRef.current = location.key
    if (pushedKeysRef.current.has(location.key)) {
      navigate(-1)
      return
    }
    goTo(HOUSE_VIEW, true)
  }

  const dropBadAddress = useEffectEvent(() => {
    if (isPresent && isReady && !viewsMatch(asked, view)) goTo(view, true)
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
  useEffect(() => dropBadAddress(), [isReady, searchParams, plants])

  // Opening a plant by its address (a reload) fetches its page ahead too.
  const prefetchShown = useEffectEvent(() => {
    if (view.kind === 'plant') queryClient.prefetchQuery(plantQuery(view.plantId))
  })

  // Focus left where nothing holds it, or still inside a details column that is
  // fading out, which takes it down with it.
  function isFocusFree(): boolean {
    return isFocusWaitingIn() || [...detailsColumns.current].some((column) => column.contains(document.activeElement))
  }

  const settleFocus = useEffectEvent(() => {
    if (view.kind === 'house' && !isHouseSettled) return

    const before = shownBeforeRef.current
    shownBeforeRef.current = view
    if (view.kind === 'plant') lastPlantIdRef.current = view.plantId
    if (viewsMatch(before, view)) return

    prefetchShown()
    if (view.kind !== 'house') return

    const opener = openerRef.current
    openerRef.current = null
    if (opener?.isConnected && isFocusFree()) {
      opener.focus({ preventScroll: true })
      return
    }
    if (!isFocusFree()) return

    const plantButton = lastPlantIdRef.current === null ? undefined : plantButtons.current.get(lastPlantIdRef.current)
    if (plantButton) plantButton.focus({ preventScroll: true })
    else focusHeading()
  })

  // biome-ignore lint/correctness/useExhaustiveDependencies: the view's change is the trigger
  useEffect(() => settleFocus(), [viewKey, isHouseSettled])

  const wantedPlantId = asked.kind === 'plant' ? asked.plantId : null
  return { view, wantedPlantId, openView, closeView }
}
