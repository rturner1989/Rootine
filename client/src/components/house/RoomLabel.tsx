import { faPlus } from '@fortawesome/free-solid-svg-icons'
import { type Ref, useLayoutEffect, useRef } from 'react'
import { useAddPlant } from '../../hooks/useAddPlant'
import { roomFacts } from '../../utils/home/roomWords'
import type { HouseRoom } from '../../utils/house/rooms'
import SpaceMenu from '../spaces/SpaceMenu'
import Action from '../ui/Action'
import ActionIcon from '../ui/ActionIcon'
import Badge from '../ui/Badge'

export type RoomLabelProps = {
  room: HouseRoom
  isMenuOpen: boolean
  onOpen: (roomId: number) => void
  onFocus: (roomId: number) => void
  onPoint: (roomId: number) => void
  onBlur: (event: React.FocusEvent) => void
  onMenuOpen: (roomId: number, isOpen: boolean) => void
  onElement: (roomId: number, element: HTMLElement | null) => void
  onAddPlantElement: (roomId: number, element: HTMLElement | null) => void
  onNameElement: (roomId: number, element: HTMLElement | null) => void
}

// A room's name and how many of its plants need care (drawn or not), with
// its actions, over its front corner. The name opens the room, and so does
// "+n more". The stage places it and marks it lit; it shows while its room is
// lit, while anything in it has focus and while its menu is open. A coral
// "+n more" (plants due beyond the places) shows the rest of the time by itself, centred on the label's point so it reads as this
// room's and not the neighbour's (data-stands-alone). It is one pill that
// slides into its slot at the end of the row, after the actions, as the label
// shows: --more-x is where the slot sits, measured whenever the row's size
// changes.
// The + and ⋮ wear the name badge's card look (Badge's paper scheme): a rim and
// a lift, so they read as solid over the paper-coloured drawing.
const ON_DRAWING = 'ring-1 ring-paper-edge shadow-warm-md'
// The ring is drawn round the badge: inside the button it would be under it.
const FOCUS_ROUND = 'group-focus-visible:ring-2 group-focus-visible:ring-emerald'
// Every part of the row stands as tall as the + and ⋮ (ActionIcon xs).
const ROW_HEIGHT = 'h-5'
// A press reaches 24px, as on the + and ⋮ beside it.
const PRESS_AREA = 'before:absolute before:inset-x-0 before:-inset-y-0.5'

function needCareWords(count: number): string {
  return count === 1 ? 'needs care' : 'need care'
}

function openRoomName(room: HouseRoom): string {
  const name = `Open ${room.name}, ${roomFacts(room.space, room.plantCount)}`
  return room.needCare > 0 ? `${name}, ${room.needCare} ${needCareWords(room.needCare)}` : name
}

function openMoreName(room: HouseRoom): string {
  return `+${room.moreDue} more ${needCareWords(room.moreDue)} in ${room.name}, open the room`
}

export default function RoomLabel({
  room,
  isMenuOpen,
  onOpen,
  onFocus,
  onPoint,
  onBlur,
  onMenuOpen,
  onElement,
  onAddPlantElement,
  onNameElement,
}: RoomLabelProps) {
  const { open: openAddPlant } = useAddPlant()
  const needCare = room.needCare
  const hasMore = room.moreDue > 0
  const rowRef = useRef<HTMLDivElement>(null)
  const slotRef = useRef<HTMLElement>(null)
  const moreRef = useRef<HTMLButtonElement>(null)
  const nameRef = useRef<HTMLButtonElement>(null)

  useLayoutEffect(() => {
    const row = rowRef.current
    const slot = slotRef.current
    const more = moreRef.current
    if (!hasMore || !row || !slot || !more) return

    // From the label's point to the slot, in exact (fractional) pixels: whole
    // offsets would leave the pill a pixel off its slot and the gaps uneven.
    const placeSlot = () => {
      const point = row.parentElement?.getBoundingClientRect().left ?? 0
      more.style.setProperty('--more-x', `${slot.getBoundingClientRect().left - point}px`)
    }
    const observer = new ResizeObserver(placeSlot)
    observer.observe(row)
    placeSlot()
    return () => observer.disconnect()
  }, [hasMore])

  // Focus put back on what opened the room, after leaving by mouse, would leave
  // the house dimmed round it until the pointer moved.
  function lightOnFocus(event: React.FocusEvent) {
    const isOpener = event.target === nameRef.current || event.target === moreRef.current
    if (!isOpener || event.target.matches(':focus-visible')) onFocus(room.id)
  }

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: it only hears focus bubbling up from its own buttons, to light the room; it is not a control
    <div
      ref={(element) => {
        onElement(room.id, element)
        return () => onElement(room.id, null)
      }}
      data-menu-open={isMenuOpen || undefined}
      className="house-label house-room-label"
      onFocus={lightOnFocus}
      onPointerEnter={() => onPoint(room.id)}
      onBlur={onBlur}
    >
      <div ref={rowRef} data-label-bar="" className="-my-1 flex w-max -translate-x-1/2 items-center gap-1 p-1">
        <Action
          variant="unstyled"
          ref={(element: HTMLButtonElement | null) => {
            nameRef.current = element
            onNameElement(room.id, element)
            return () => {
              nameRef.current = null
              onNameElement(room.id, null)
            }
          }}
          aria-label={openRoomName(room)}
          onClick={() => onOpen(room.id)}
          className={`group relative flex rounded-full ${PRESS_AREA}`}
        >
          <Badge
            scheme="paper"
            variant="tag"
            className={`max-w-[220px] whitespace-nowrap ${FOCUS_ROUND} ${ROW_HEIGHT}`}
          >
            <span className="min-w-0 truncate">{room.name}</span>
            {needCare > 0 && <span className="shrink-0">{` · ${needCare}`}</span>}
          </Badge>
        </Action>
        <ActionIcon
          ref={(element) => {
            onAddPlantElement(room.id, element)
            return () => onAddPlantElement(room.id, null)
          }}
          icon={faPlus}
          label={`Add a plant to ${room.name}`}
          scheme="overlay"
          size="xs"
          className={ON_DRAWING}
          onClick={() => openAddPlant({ defaultSpaceId: room.id })}
        />
        <SpaceMenu
          space={room.space}
          label={`${room.name} actions`}
          scheme="overlay"
          size="xs"
          triggerClassName={ON_DRAWING}
          onOpenChange={(isOpen) => onMenuOpen(room.id, isOpen)}
        />
        {hasMore && <MoreDue ref={slotRef} count={room.moreDue} className="invisible" />}
      </div>
      {hasMore && (
        <Action
          variant="unstyled"
          ref={moreRef}
          data-stands-alone=""
          aria-label={openMoreName(room)}
          onClick={() => onOpen(room.id)}
          className={`group absolute top-0 left-0 flex rounded-full ${PRESS_AREA}`}
        >
          <MoreDue count={room.moreDue} className={FOCUS_ROUND} />
        </Action>
      )}
    </div>
  )
}

function MoreDue({ ref, count, className }: { ref?: Ref<HTMLElement>; count: number; className: string }) {
  return (
    <Badge
      ref={ref}
      scheme="coral"
      variant="solid"
      aria-hidden="true"
      className={`whitespace-nowrap shadow-warm-sm ${ROW_HEIGHT} ${className}`}
    >
      {`+${count} more`}
    </Badge>
  )
}
