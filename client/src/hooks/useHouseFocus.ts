import { type RefObject, useEffect, useEffectEvent, useRef } from 'react'
import { isDialogOpen, isFocusWaitingIn } from '../utils/focus'
import { HOUSE_VIEW, type HouseView, viewKey, viewsMatch } from '../utils/house/view'

// openerRef: what opened the view, when it still stands. plantButtons and
// roomButtons: the buttons drawn on the house for its plants and its rooms'
// names. detailsColumns: every details column on the page, as one may still be
// fading out. isHouseSettled: false until the stage says the house is whole,
// when those buttons are usable again.
type Options = {
  view: HouseView
  openerRef: RefObject<HTMLElement | null>
  isHouseSettled: boolean
  plantButtons: RefObject<Map<number, HTMLElement>>
  roomButtons: RefObject<Map<number, HTMLElement>>
  detailsColumns: RefObject<Set<HTMLElement>>
  focusHeading: () => void
}

// Coming back to the whole house, focus returns to what opened the plant or
// room, else to its button on the house, else to the page heading. (On the way
// in, DetailsColumn takes it.)
export function useHouseFocus({
  view,
  openerRef,
  isHouseSettled,
  plantButtons,
  roomButtons,
  detailsColumns,
  focusHeading,
}: Options): void {
  const shownBeforeRef = useRef<HouseView>(HOUSE_VIEW)

  // Focus left where nothing holds it, or still inside a details column that is
  // fading out, which takes it down with it. An open dialog keeps its own.
  function isFocusFree(): boolean {
    if (isDialogOpen()) return false
    return isFocusWaitingIn() || [...detailsColumns.current].some((column) => column.contains(document.activeElement))
  }

  function buttonOf(left: HouseView): HTMLElement | undefined {
    if (left.kind === 'plant') return plantButtons.current.get(left.plantId)
    if (left.kind === 'room') return roomButtons.current.get(left.roomId)
    return undefined
  }

  const settleFocus = useEffectEvent(() => {
    if (view.kind === 'house' && !isHouseSettled) return

    const before = shownBeforeRef.current
    shownBeforeRef.current = view
    if (view.kind !== 'house' || viewsMatch(before, view)) return

    const opener = openerRef.current
    openerRef.current = null
    if (!isFocusFree()) return

    const target = opener?.isConnected ? opener : buttonOf(before)
    target?.focus({ preventScroll: true })
    // Before the house's first frame its buttons are there but can't take focus.
    if (!target || document.activeElement !== target) focusHeading()
  })

  const shownKey = viewKey(view)
  // biome-ignore lint/correctness/useExhaustiveDependencies: the view's change is the trigger
  useEffect(() => settleFocus(), [shownKey, isHouseSettled])
}
