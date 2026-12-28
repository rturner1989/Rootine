import type { HouseRoom } from '../../utils/house/rooms'

// A lit room's name and, when any do, how many of its plants need care (the ones drawn), over its front corner. The
// stage places it and shows it only while its room is lit.
type RoomLabelProps = {
  room: HouseRoom
  onElement: (roomId: number, element: HTMLElement | null) => void
}

export default function RoomLabel({ room, onElement }: RoomLabelProps) {
  return (
    <div
      ref={(element) => {
        onElement(room.id, element)
        return () => onElement(room.id, null)
      }}
      data-room-label={room.id}
      aria-hidden="true"
      className="house-label house-room-label z-10"
    >
      <span className="block w-max -translate-x-1/2 whitespace-nowrap rounded-full bg-paper px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.1em] text-ink-soft shadow-warm-sm">
        {room.name}
        {room.plants.length > 0 && ` · ${room.plants.length}`}
      </span>
    </div>
  )
}
