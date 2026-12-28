import { faPlus } from '@fortawesome/free-solid-svg-icons'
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
  onBlur: (event: React.FocusEvent) => void
  onMenuOpen: (roomId: number, isOpen: boolean) => void
  onElement: (roomId: number, element: HTMLElement | null) => void
  onAddPlantElement: (roomId: number, element: HTMLElement | null) => void
}

// A room's name and how many of its plants need care (the ones drawn), with
// its actions, over its front corner. The stage places it and marks it lit;
// it shows while its room is lit, while anything in it has focus and while its
// menu is open. A coral "+n more" (plants due beyond the places) shows the
// rest of the time by itself, centred on the label's point so it reads as this
// room's and not the neighbour's (data-stands-alone); in the full label it
// takes its place in the row. It is a count, never a link away from the house,
// and screen readers hear it in the room's group name.
export default function RoomLabel({
  room,
  isMenuOpen,
  onEdit,
  onArchive,
  onDelete,
  onFocus,
  onBlur,
  onMenuOpen,
  onElement,
  onAddPlantElement,
}: RoomLabelProps) {
  const { open: openAddPlant } = useAddPlant()
  const drawn = room.plants.length

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: it only hears focus bubbling up from its own buttons, to light the room; it is not a control
    <div
      ref={(element) => {
        onElement(room.id, element)
        return () => onElement(room.id, null)
      }}
      data-menu-open={isMenuOpen || undefined}
      className="house-label house-room-label z-10"
      onFocus={() => onFocus(room.id)}
      onBlur={onBlur}
    >
      <div className="flex w-max -translate-x-1/2 items-center gap-1">
        <Badge scheme="paper" variant="tag" aria-hidden="true" className="max-w-[220px] whitespace-nowrap">
          <span className="min-w-0 truncate">{room.name}</span>
          {drawn > 0 && <span className="shrink-0">{` · ${drawn}`}</span>}
        </Badge>
        {room.moreDue > 0 && <MoreDue count={room.moreDue} />}
        <ActionIcon
          ref={(element) => {
            onAddPlantElement(room.id, element)
            return () => onAddPlantElement(room.id, null)
          }}
          icon={faPlus}
          label={`Add a plant to ${room.name}`}
          scheme="overlay"
          size="xs"
          onClick={() => openAddPlant({ defaultSpaceId: room.id })}
        />
        <SpaceMenu
          space={room.space}
          label={`${room.name} actions`}
          scheme="overlay"
          size="xs"
          onEdit={onEdit}
          onArchive={onArchive}
          onDelete={onDelete}
          onOpenChange={(isOpen) => onMenuOpen(room.id, isOpen)}
        />
      </div>
      {room.moreDue > 0 && <MoreDue count={room.moreDue} className="absolute top-0 -translate-x-1/2" standsAlone />}
    </div>
  )
}

function MoreDue({
  count,
  className = '',
  standsAlone = false,
}: {
  count: number
  className?: string
  standsAlone?: boolean
}) {
  return (
    <span
      aria-hidden="true"
      data-stands-alone={standsAlone || undefined}
      className={`rounded-full bg-coral px-[9px] py-[3px] text-[10px] font-extrabold tracking-[0.04em] whitespace-nowrap text-on-coral shadow-warm-sm ${className}`}
    >
      {`+${count} more`}
    </span>
  )
}
