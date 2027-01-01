import { AnimatePresence, motion } from 'motion/react'
import { useRef } from 'react'
import type { Plant } from '../../types/plant'
import type { Space } from '../../types/space'
import { capitalise } from '../../utils/capitalise'
import { roomHeadingId } from '../../utils/home/headings'
import type { HomeRoom } from '../../utils/home/rooms'
import { roomFacts, waitingLine } from '../../utils/home/roomWords'
import { FADE } from '../../utils/motion'
import { formatSpaceName } from '../../utils/spaceIcons'
import EmptyState from '../ui/EmptyState'
import Heading from '../ui/Heading'
import EmptyRoomArt from './EmptyRoomArt'
import PlantTile from './PlantTile'
import RoomActions from './RoomActions'

function emptyRoomLine(space: Space): string {
  const setting = space.category === 'outdoor' ? 'Open air' : `${capitalise(space.light_level)} light`
  return `${setting} and room to spare. The first plant to move in gets the best spot.`
}

function roomSummary(waiting: Plant[]): { text: string; textClass: string } {
  if (waiting.length === 0) return { text: 'All quiet in here.', textClass: 'text-emerald' }
  return { text: waitingLine(waiting), textClass: 'text-coral-deep' }
}

// onHeadingElement / onPlantMenuElement: the Simple view's hold on this room's
// heading and on each tile's menu button, which it sends focus to.
export type RoomProps = {
  room: HomeRoom
  onHeadingElement: (spaceId: number, element: HTMLElement | null) => void
  onPlantMenuElement: (plant: Plant, element: HTMLElement | null) => void
}

export default function Room({ room: { space, plants, waiting }, onHeadingElement, onPlantMenuElement }: RoomProps) {
  const headingRef = useRef<HTMLHeadingElement>(null)
  const displayName = formatSpaceName(space.name)
  const summary = roomSummary(waiting)
  const headingId = roomHeadingId(space.id)
  const isEmpty = plants.length === 0

  function keepHeading(element: HTMLHeadingElement | null) {
    headingRef.current = element
    onHeadingElement(space.id, element)
    return () => {
      headingRef.current = null
      onHeadingElement(space.id, null)
    }
  }

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2.5 pb-7">
      <div className="flex items-start gap-2">
        <div className="relative flex-1 min-w-0 flex flex-col gap-0.5">
          <span className="eyebrow-label text-ink-soft">{roomFacts(space, plants.length)}</span>
          <Heading
            ref={keepHeading}
            as="h2"
            id={headingId}
            tabIndex={-1}
            className="self-start max-w-full pr-1 text-ink scroll-mt-6"
          >
            {displayName}
          </Heading>
          <AnimatePresence initial={false} mode="popLayout">
            {!isEmpty && (
              <motion.p
                key="summary"
                {...FADE}
                className={`font-display italic text-[17px] [overflow-wrap:anywhere] ${summary.textClass}`}
              >
                {summary.text}
              </motion.p>
            )}
          </AnimatePresence>
        </div>
        <RoomActions space={space} />
      </div>

      <div className="relative">
        <AnimatePresence initial={false} mode="popLayout">
          {isEmpty ? (
            <motion.div key="empty" {...FADE}>
              <EmptyState
                variant="beside"
                headingLevel="h3"
                icon={<EmptyRoomArt isOutdoor={space.category === 'outdoor'} />}
                title="No plants in here yet"
                description={emptyRoomLine(space)}
              />
            </motion.div>
          ) : (
            <motion.div key="plants" {...FADE}>
              <ul className="plant-tile-grid list-none p-0 m-0">
                {plants.map((plant) => (
                  <PlantTile
                    key={plant.id}
                    plant={plant}
                    roomHeadingRef={headingRef}
                    onMenuElement={onPlantMenuElement}
                  />
                ))}
              </ul>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  )
}
