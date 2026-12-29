import { faPlus } from '@fortawesome/free-solid-svg-icons'
import { type Ref, useLayoutEffect, useRef } from 'react'
import { useAddPlant } from '../../hooks/useAddPlant'
import type { Space } from '../../types/space'
import type { HouseRoom } from '../../utils/house/rooms'
import SpaceMenu from '../spaces/SpaceMenu'
import ActionIcon from '../ui/ActionIcon'
import Badge from '../ui/Badge'

export type RoomLabelProps = {
  room: HouseRoom
  isMenuOpen: boolean
  onEdit: (space: Space) => void
  onArchive: (space: Space) => void
  onDelete: (space: Space) => void
  onFocus: (roomId: number) => void
  onPoint: (roomId: number) => void
  onBlur: (event: React.FocusEvent) => void
  onMenuOpen: (roomId: number, isOpen: boolean) => void
  onElement: (roomId: number, element: HTMLElement | null) => void
  onAddPlantElement: (roomId: number, element: HTMLElement | null) => void
}

// A room's name and how many of its plants need care (drawn or not), with
// its actions, over its front corner. The stage places it and marks it lit;
// it shows while its room is lit, while anything in it has focus and while its
// menu is open. A coral "+n more" (plants due beyond the places) shows the
// rest of the time by itself, centred on the label's point so it reads as this
// room's and not the neighbour's (data-stands-alone). It is one pill that
// slides into its slot at the end of the row, after the actions, as the label
// shows: --more-x is where the
// slot sits, measured whenever the row's size changes. It is a count, never a
// link away from the house, and screen readers hear it in the room's group name.
// The + and ⋮ wear the name badge's card look (Badge's paper scheme): a rim and
// a lift, so they read as solid over the paper-coloured drawing.
const ON_DRAWING = 'ring-1 ring-paper-edge shadow-warm-md'
// Every part of the row stands as tall as the + and ⋮ (ActionIcon xs).
const ROW_HEIGHT = 'h-5'

export default function RoomLabel({
  room,
  isMenuOpen,
  onEdit,
  onArchive,
  onDelete,
  onFocus,
  onPoint,
  onBlur,
  onMenuOpen,
  onElement,
  onAddPlantElement,
}: RoomLabelProps) {
  const { open: openAddPlant } = useAddPlant()
  const needCare = room.plants.length + room.moreDue
  const hasMore = room.moreDue > 0
  const rowRef = useRef<HTMLDivElement>(null)
  const slotRef = useRef<HTMLElement>(null)
  const moreRef = useRef<HTMLElement>(null)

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

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: it only hears focus bubbling up from its own buttons, to light the room; it is not a control
    <div
      ref={(element) => {
        onElement(room.id, element)
        return () => onElement(room.id, null)
      }}
      data-menu-open={isMenuOpen || undefined}
      className="house-label house-room-label z-30"
      onFocus={() => onFocus(room.id)}
      onPointerEnter={() => onPoint(room.id)}
      onBlur={onBlur}
    >
      <div ref={rowRef} data-label-bar="" className="-my-1 flex w-max -translate-x-1/2 items-center gap-1 p-1">
        <Badge
          scheme="paper"
          variant="tag"
          aria-hidden="true"
          className={`max-w-[220px] whitespace-nowrap ${ROW_HEIGHT}`}
        >
          <span className="min-w-0 truncate">{room.name}</span>
          {needCare > 0 && <span className="shrink-0">{` · ${needCare}`}</span>}
        </Badge>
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
          onEdit={onEdit}
          onArchive={onArchive}
          onDelete={onDelete}
          onOpenChange={(isOpen) => onMenuOpen(room.id, isOpen)}
        />
        {room.moreDue > 0 && <MoreDue ref={slotRef} count={room.moreDue} className="invisible" />}
      </div>
      {room.moreDue > 0 && <MoreDue ref={moreRef} count={room.moreDue} className="absolute top-0 left-0" standsAlone />}
    </div>
  )
}

function MoreDue({
  ref,
  count,
  className = '',
  standsAlone = false,
}: {
  ref: Ref<HTMLElement>
  count: number
  className?: string
  standsAlone?: boolean
}) {
  return (
    <Badge
      ref={ref}
      scheme="coral"
      variant="solid"
      aria-hidden="true"
      data-stands-alone={standsAlone || undefined}
      className={`whitespace-nowrap shadow-warm-sm ${ROW_HEIGHT} ${className}`}
    >
      {`+${count} more`}
    </Badge>
  )
}
