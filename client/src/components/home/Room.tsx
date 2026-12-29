import { faPlus } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { AnimatePresence, motion } from 'motion/react'
import { useRef } from 'react'
import { useAddPlant } from '../../hooks/useAddPlant'
import type { Plant } from '../../types/plant'
import type { Space } from '../../types/space'
import { capitalise } from '../../utils/capitalise'
import { roomHeadingId } from '../../utils/home/headings'
import type { HomeRoom } from '../../utils/home/rooms'
import { FADE } from '../../utils/motion'
import { pluralize } from '../../utils/pluralize'
import { formatSpaceName } from '../../utils/spaceIcons'
import SpaceMenu from '../spaces/SpaceMenu'
import Action from '../ui/Action'
import EmptyState from '../ui/EmptyState'
import Heading from '../ui/Heading'
import EmptyRoomArt from './EmptyRoomArt'
import PlantTile from './PlantTile'

const NAME_LIST = new Intl.ListFormat('en-GB', { style: 'long', type: 'conjunction' })

function roomFacts(space: Space, plantCount: number): string {
  const count = pluralize(plantCount, 'plant')
  if (space.category === 'outdoor') return `${count} · outdoors`
  return `${count} · ${capitalise(space.light_level)} light · ${space.humidity_level} humidity`
}

function emptyRoomLine(space: Space): string {
  const setting = space.category === 'outdoor' ? 'Open air' : `${capitalise(space.light_level)} light`
  return `${setting} and room to spare. The first plant to move in gets the best spot.`
}

function roomSummary(waiting: Plant[]): { text: string; textClass: string } {
  if (waiting.length === 0) return { text: 'All quiet in here.', textClass: 'text-emerald' }

  const names = NAME_LIST.format(waiting.map((plant) => plant.nickname))
  const verb = waiting.length === 1 ? 'is' : 'are'
  return { text: `${names} ${verb} waiting on you.`, textClass: 'text-coral-deep' }
}

// onHeadingElement / onPlantMenuElement: the Simple view's hold on this room's
// heading and on each tile's menu button, which it sends focus to.
export type RoomProps = {
  room: HomeRoom
  onEdit: (space: Space) => void
  onArchive: (space: Space) => void
  onDelete: (space: Space) => void
  onEditPlant: (plant: Plant) => void
  onDeletePlant: (plant: Plant) => void
  onHeadingElement: (spaceId: number, element: HTMLElement | null) => void
  onPlantMenuElement: (plant: Plant, element: HTMLElement | null) => void
}

export default function Room({
  room: { space, plants, waiting },
  onEdit,
  onArchive,
  onDelete,
  onEditPlant,
  onDeletePlant,
  onHeadingElement,
  onPlantMenuElement,
}: RoomProps) {
  const { open: openAddPlant } = useAddPlant()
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
        <div className="shrink-0 flex items-center gap-2">
          <Action
            variant="quiet"
            onClick={() => openAddPlant({ defaultSpaceId: space.id })}
            aria-label={`Add a plant to ${displayName}`}
          >
            <FontAwesomeIcon icon={faPlus} className="w-3 h-3" aria-hidden="true" />
            Add a plant
          </Action>
          <SpaceMenu
            space={space}
            label={`${displayName} actions`}
            onEdit={onEdit}
            onArchive={onArchive}
            onDelete={onDelete}
          />
        </div>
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
                    onEdit={onEditPlant}
                    onDelete={onDeletePlant}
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
