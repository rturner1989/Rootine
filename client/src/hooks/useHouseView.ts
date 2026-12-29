import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import type { Plant } from '../types/plant'
import { isFocusWaitingIn } from '../utils/focus'
import { PAGE_HEADING_ID } from '../utils/home/headings'
import type { DayRow } from '../utils/home/nextFewDays'
import type { HouseRoom } from '../utils/house/rooms'
import { HOUSE_VIEW, type HouseView, judgeView, readView, viewSearch } from '../utils/house/view'
import { plantQuery } from './usePlants'

// isReady: the house is showing and has drawn its first frame; a view is only
// judged, and shown, once it has. isPresent: false while Home slides out, when
// the address is already the next page's, so the view it had is kept.
type Options = {
  isReady: boolean
  isPresent: boolean
  plants: Plant[]
  rooms: HouseRoom[]
  days: DayRow[]
}

//   wantedPlantId  the plant the address asks for, before it is judged, so the
//                  house can keep it drawn while it comes forward
//   returnPlantId  the plant a list was left for, on the way back to that list,
//                  so the list can put focus on its row
export type HouseViewControl = {
  view: HouseView
  wantedPlantId: number | null
  returnPlantId: number | null
  openView: (view: HouseView) => void
  closeView: () => void
}

// Focus left where nothing holds it, or still inside a details column that is
// fading out, which takes it down with it.
function isFocusFree(): boolean {
  return isFocusWaitingIn() || Boolean(document.activeElement?.closest('[data-details-column]'))
}

function viewsMatch(first: HouseView, second: HouseView): boolean {
  return viewSearch(new URLSearchParams(), first).toString() === viewSearch(new URLSearchParams(), second).toString()
}

// What stands in front of the house, as the address says (house doc §11, step 5):
// opening pushes a history entry and drops space_id; closing goes back when the
// entry on show is one this visit pushed, else replaces the address, so a
// reload or a pasted address never leaves a step behind. An address naming nothing real is
// replaced once the plants have loaded and the house has drawn. Focus returns
// to what opened a view, else to its plant's button, else to the heading.
export function useHouseView({ isReady, isPresent, plants, rooms, days }: Options): HouseViewControl {
  const [searchParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [heldSearch, setHeldSearch] = useState(searchParams.toString())
  if (isPresent && heldSearch !== searchParams.toString()) setHeldSearch(searchParams.toString())
  const asked = readView(new URLSearchParams(heldSearch))
  const view = isReady ? judgeView(asked, plants, rooms, days) : HOUSE_VIEW
  const viewKey = viewSearch(new URLSearchParams(), view).toString()
  const pushedKeysRef = useRef(new Set<string>())
  const isPushingRef = useRef(false)
  const closingKeyRef = useRef<string | null>(null)
  const openerRef = useRef<HTMLElement | null>(null)
  const lastPlantIdRef = useRef<number | null>(null)
  const shownBeforeRef = useRef<HouseView>(HOUSE_VIEW)
  const [returnPlantId, setReturnPlantId] = useState<number | null>(null)

  function goTo(next: HouseView, replace: boolean) {
    navigate({ search: viewSearch(searchParams, next).toString() }, { replace })
  }

  function openView(next: HouseView) {
    if (view.kind === 'house') openerRef.current = document.activeElement as HTMLElement | null
    isPushingRef.current = true
    setReturnPlantId(null)
    if (next.kind === 'plant') queryClient.prefetchQuery(plantQuery(next.plantId))
    goTo(next, false)
  }

  function closeView() {
    setReturnPlantId(view.kind === 'plant' ? view.plantId : null)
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

  const settleFocus = useEffectEvent(() => {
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

    const plantButton = document.querySelector<HTMLElement>(`[data-plant-button="${lastPlantIdRef.current}"]`)
    if (plantButton) plantButton.focus({ preventScroll: true })
    else document.getElementById(PAGE_HEADING_ID)?.focus()
  })

  // biome-ignore lint/correctness/useExhaustiveDependencies: the view's change is the trigger
  useEffect(() => settleFocus(), [viewKey])

  const wantedPlantId = asked.kind === 'plant' ? asked.plantId : null
  return { view, wantedPlantId, returnPlantId, openView, closeView }
}
