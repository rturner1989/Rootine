import { faCheck, faCloudRain, faDroplet, faSeedling, type IconDefinition } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useEffect, useEffectEvent } from 'react'
import { Link } from 'react-router-dom'
import { plantQuery } from '../../hooks/usePlants'
import { usePrefetchOnIntent } from '../../hooks/usePrefetchOnIntent'
import type { CareChip } from '../../utils/home/nextFewDays'
import { pluralize } from '../../utils/pluralize'
import Action from '../ui/Action'

const DONE_MS = 650

const MARKS = {
  water: { icon: faDroplet, colours: 'bg-sky text-sky-deep' },
  feed: { icon: faSeedling, colours: 'bg-mint text-emerald' },
  rain: { icon: faCloudRain, colours: 'bg-paper-deep text-ink-soft' },
  done: { icon: faCheck, colours: 'bg-emerald text-paper' },
} satisfies Record<string, { icon: IconDefinition; colours: string }>

function Mark({ kind }: { kind: keyof typeof MARKS }) {
  const { icon, colours } = MARKS[kind]
  return (
    <span
      aria-hidden="true"
      className={`shrink-0 w-4 h-4 rounded-full inline-flex items-center justify-center ${colours}`}
    >
      <FontAwesomeIcon icon={icon} className="w-2.5 h-2.5" />
    </span>
  )
}

function chipName({ plant, care, isLeftToRain, daysLate }: CareChip): string {
  const words: string[] = [...care]
  if (isLeftToRain) words.push('left to the rain')
  const overdue = daysLate > 0 ? `, ${pluralize(daysLate, 'day')} overdue` : ''
  return `${plant.nickname}: ${words.join(' and ')}${overdue}`
}

// onOpen: on the house a chip brings its plant forward rather than opening its page.
export type PlantChipProps = { chip: CareChip; onOpen?: (plantId: number) => void }

export default function PlantChip({ chip, onOpen }: PlantChipProps) {
  const { plant, care, isLeftToRain, daysLate } = chip
  const prefetchHandlers = usePrefetchOnIntent(plantQuery(plant.id))
  const className = `plant-chip no-underline ${daysLate > 0 ? 'plant-chip-late' : ''}`
  const content = (
    <>
      <span className="truncate">{plant.nickname}</span>
      {care.map((kind) => (
        <Mark key={kind} kind={kind} />
      ))}
      {isLeftToRain && <Mark kind="rain" />}
    </>
  )

  if (onOpen)
    return (
      <Action
        variant="unstyled"
        aria-label={chipName(chip)}
        data-plant-chip={plant.id}
        onClick={() => onOpen(plant.id)}
        className={className}
      >
        {content}
      </Action>
    )

  return (
    <Link to={`/plants/${plant.id}`} aria-label={chipName(chip)} {...prefetchHandlers} className={className}>
      {content}
    </Link>
  )
}

export type DonePlantChipProps = { chip: CareChip; onEnd: () => void }

export function DonePlantChip({ chip, onEnd }: DonePlantChipProps) {
  const end = useEffectEvent(onEnd)

  useEffect(() => {
    const timer = setTimeout(() => end(), DONE_MS)
    return () => clearTimeout(timer)
  }, [])

  return (
    <span className="plant-chip pointer-events-none">
      <span className="truncate">{chip.plant.nickname}</span>
      <Mark kind="done" />
      <span className="sr-only">done</span>
    </span>
  )
}
