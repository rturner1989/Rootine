import { faBoxArchive, faPenToSquare, faPlus, faTrash } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useAddPlant } from '../../hooks/useAddPlant'
import type { Plant } from '../../types/plant'
import type { Space } from '../../types/space'
import { capitalise } from '../../utils/capitalise'
import { roomHeadingId } from '../../utils/homeHeadings'
import type { HomeRoom } from '../../utils/homeRooms'
import { pluralize } from '../../utils/pluralize'
import { formatSpaceName } from '../../utils/spaceIcons'
import Action from '../ui/Action'
import Heading from '../ui/Heading'
import Menu from '../ui/Menu'
import PlantTile from './PlantTile'

const NAME_LIST = new Intl.ListFormat('en-GB', { style: 'long', type: 'conjunction' })

function roomFacts(space: Space, plantCount: number): string {
  const count = pluralize(plantCount, 'plant')
  if (space.category === 'outdoor') return `${count} · outdoors`
  return `${count} · ${capitalise(space.light_level)} light · ${space.humidity_level} humidity`
}

function roomSummary(plants: Plant[], waiting: Plant[]): { text: string; textClass: string } {
  if (plants.length === 0) return { text: 'No plants in here yet.', textClass: 'text-ink-soft' }
  if (waiting.length === 0) return { text: 'All quiet in here.', textClass: 'text-emerald' }

  const names = NAME_LIST.format(waiting.map((plant) => plant.nickname))
  const verb = waiting.length === 1 ? 'is' : 'are'
  return { text: `${names} ${verb} waiting on you.`, textClass: 'text-coral-deep' }
}

export type RoomProps = {
  room: HomeRoom
  onEdit: (space: Space) => void
  onArchive: (space: Space) => void
  onDelete: (space: Space) => void
}

export default function Room({ room: { space, plants, waiting }, onEdit, onArchive, onDelete }: RoomProps) {
  const { open: openAddPlant } = useAddPlant()
  const displayName = formatSpaceName(space.name)
  const summary = roomSummary(plants, waiting)
  const headingId = roomHeadingId(space.id)

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2.5 pb-7">
      <div className="flex items-start gap-2">
        <div className="flex-1 min-w-0 flex flex-col gap-0.5">
          <span className="eyebrow-label text-ink-soft">{roomFacts(space, plants.length)}</span>
          <Heading
            as="h2"
            id={headingId}
            tabIndex={-1}
            className="self-start max-w-full pr-1 text-ink scroll-mt-6 [overflow-wrap:anywhere]"
          >
            {displayName}
          </Heading>
          <p className={`font-display italic text-[17px] [overflow-wrap:anywhere] ${summary.textClass}`}>
            {summary.text}
          </p>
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
          <Menu label={`${displayName} actions`}>
            <Menu.Trigger />
            <Menu.Items>
              <Menu.Item icon={faPenToSquare} onClick={() => onEdit(space)}>
                Edit space
              </Menu.Item>
              <Menu.Item icon={faBoxArchive} onClick={() => onArchive(space)}>
                Archive space
              </Menu.Item>
              <Menu.Divider />
              <Menu.Item icon={faTrash} variant="danger" onClick={() => onDelete(space)}>
                Delete space
              </Menu.Item>
            </Menu.Items>
          </Menu>
        </div>
      </div>

      {plants.length > 0 && (
        <ul className="plant-tile-grid list-none p-0 m-0">
          {plants.map((plant) => (
            <PlantTile key={plant.id} plant={plant} />
          ))}
        </ul>
      )}
    </section>
  )
}
