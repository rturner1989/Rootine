import { useEffect, useRef } from 'react'
import type { Plant } from '../../types/plant'
import { isLate } from '../../utils/care/order'
import { careLine } from '../../utils/care/status'
import Action from '../ui/Action'
import Heading from '../ui/Heading'

export type PlantListProps = {
  eyebrow: string
  title: string
  plants: Plant[]
  onOpen: (plantId: number) => void
  focusPlantId: number | null
}

// The plants a room or a Next few days row doesn't show, on a card in the
// details column: each row opens that plant brought forward. Back from one,
// focus returns to its row.
export default function PlantList({ eyebrow, title, plants, onOpen, focusPlantId }: PlantListProps) {
  const listRef = useRef<HTMLUListElement>(null)

  useEffect(() => {
    if (focusPlantId === null) return

    listRef.current?.querySelector<HTMLElement>(`[data-plant-row="${focusPlantId}"]`)?.focus({ preventScroll: true })
  }, [focusPlantId])

  return (
    <div className="ml-auto flex max-h-full w-full max-w-[400px] min-h-0 flex-col gap-3 rounded-md bg-paper p-[22px] shadow-warm-md ring-1 ring-paper-edge">
      <span className="eyebrow-label text-coral-deep">{eyebrow}</span>
      <Heading as="h2" variant="panel" className="text-ink">
        {title}
      </Heading>
      <ul ref={listRef} className="m-0 flex min-h-0 list-none flex-col gap-1.5 overflow-y-auto p-0">
        {plants.map((plant) => (
          <li key={plant.id}>
            <Action
              variant="unstyled"
              onClick={() => onOpen(plant.id)}
              data-plant-row={plant.id}
              className="flex w-full flex-col items-start gap-0.5 [overflow-wrap:anywhere] rounded-md bg-paper-deep px-3 py-2.5 text-left transition-colors hover:bg-mint"
            >
              <span className="text-sm font-extrabold text-ink">{plant.nickname}</span>
              <span className={`text-xs ${isLate(plant) ? 'text-coral-deep' : 'text-ink-soft'}`}>
                {careLine(plant)}
              </span>
            </Action>
          </li>
        ))}
      </ul>
    </div>
  )
}
