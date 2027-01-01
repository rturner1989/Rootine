import type { Plant } from '../../types/plant'
import { HEALTH_LOOK } from '../../utils/plant/health'

type PlantTagProps = {
  plant: Plant
  isShown: boolean
  hasDot: boolean
  onElement: (plantId: number, element: HTMLElement | null) => void
}

// A plant of an opened room: its name and state over its leaves, placed by the
// stage as a callout is. Its tile says the same and takes the focus, so this is
// for the eye alone. The tag comes last, as the stage measures the last child.
export default function PlantTag({ plant, isShown, hasDot, onElement }: PlantTagProps) {
  const health = HEALTH_LOOK[plant.health_state]
  return (
    <div
      ref={(element) => {
        onElement(plant.id, element)
        return () => onElement(plant.id, null)
      }}
      aria-hidden="true"
      className="house-label house-plant-label"
    >
      {plant.care_due.length > 0 && <span className="care-ring" />}
      {hasDot && <span className="gold-dot" />}
      <span className={`plant-tag ${isShown ? '' : 'opacity-0'}`}>
        <span className="min-w-0 truncate text-ink">{plant.nickname}</span>
        <span className={`shrink-0 ${health.textClass}`}>{health.label}</span>
      </span>
    </div>
  )
}
