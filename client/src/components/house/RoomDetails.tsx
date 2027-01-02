import { AnimatePresence, motion } from 'motion/react'
import { type RefObject, useRef } from 'react'
import { roomPlantAddress } from '../../utils/address'
import type { HomeRoom } from '../../utils/home/rooms'
import { emptyRoomLine, roomFacts, waitingLine } from '../../utils/home/roomWords'
import { keepNewest } from '../../utils/keepElement'
import { FADE } from '../../utils/motion'
import { lookUrl } from '../../utils/plant/pictures'
import { formatSpaceName } from '../../utils/spaceIcons'
import AddPlantButton from '../home/AddPlantButton'
import PlantTile from '../home/PlantTile'
import RoomActions from '../home/RoomActions'
import EmptyState from '../ui/EmptyState'
import Heading from '../ui/Heading'

const FIRST_PLANT_URL = lookUrl({ shape: 'leafy', healthState: 'thriving', personality: 'chill' })

// headingRef: the room's name, where focus goes when a tile that held it leaves.
// Two rooms' details share it for the moment of a step, and the newer has it.
// litPlantId: the plant pointed at, on its tile or in the drawing.
export type RoomDetailsProps = {
  room: HomeRoom
  headingRef: RefObject<HTMLHeadingElement | null>
  litPlantId: number | null
  onLight: (plantId: number, isLit: boolean) => void
}

// An open room's details, made of the Simple view's pieces. Its name is the
// page's top heading, as the headline is away.
//
// The tiles scroll, never the page. The line above them names every plant waiting,
// so it stops at three lines, and should the words still leave less than a tile's
// height, the whole of this scrolls. It reaches 4px past its box to clip no shadow.
export default function RoomDetails({
  room: { space, plants, waiting },
  headingRef,
  litPlantId,
  onLight,
}: RoomDetailsProps) {
  const displayName = formatSpaceName(space.name)
  const isQuiet = waiting.length === 0
  const isEmpty = plants.length === 0
  const emptyRef = useRef<HTMLDivElement>(null)

  // Add a plant hands focus back to the button that opened it, which is on its
  // way out once the room has its first plant.
  function passFocusOn() {
    if (isEmpty || !emptyRef.current?.contains(document.activeElement)) return

    headingRef.current?.focus({ preventScroll: true })
  }

  function renderPlants() {
    if (isEmpty)
      return (
        <motion.div key="empty" ref={emptyRef} {...FADE} className="flex flex-1">
          <EmptyState
            framed={false}
            icon={<img src={FIRST_PLANT_URL} alt="" width={90} height={105} />}
            title="No plants in here yet"
            description={emptyRoomLine(space)}
            actions={<AddPlantButton space={space} variant="primary" />}
          />
        </motion.div>
      )

    return (
      <motion.ul
        key="plants"
        {...FADE}
        className="plant-tile-grid flex-1 min-h-64 content-start list-none overflow-y-auto m-0 -ml-1 py-1 pl-1 pr-0"
      >
        {plants.map((plant) => (
          <PlantTile
            key={plant.id}
            plant={plant}
            to={roomPlantAddress(space.id, plant.id)}
            roomHeadingRef={headingRef}
            isLit={plant.id === litPlantId}
            onLight={onLight}
          />
        ))}
      </motion.ul>
    )
  }

  return (
    <div className="absolute -inset-1 flex flex-col gap-3 overflow-y-auto p-1">
      <div className="flex items-start gap-3">
        <div className="flex flex-1 min-w-0 flex-col gap-1">
          <span className="eyebrow-label text-ink-soft">{roomFacts(space, plants.length)}</span>
          <Heading
            ref={(heading) => keepNewest(headingRef, heading)}
            variant="display-lg"
            tabIndex={-1}
            className="self-start max-w-full pr-1 text-ink"
          >
            {displayName}
          </Heading>
        </div>
        <RoomActions space={space} hasAdd={!isEmpty} />
      </div>
      <p
        aria-live="polite"
        className={`font-display italic text-[21px] leading-[1.35] line-clamp-3 [overflow-wrap:anywhere] empty:hidden ${isQuiet ? 'text-emerald' : 'text-coral-deep'}`}
      >
        {!isEmpty && (isQuiet ? 'All quiet in here. Everyone is looked after.' : waitingLine(waiting))}
      </p>
      <AnimatePresence initial={false} mode="popLayout" onExitComplete={passFocusOn}>
        {renderPlants()}
      </AnimatePresence>
    </div>
  )
}
