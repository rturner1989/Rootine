import { AnimatePresence, motion } from 'motion/react'
import type { Plant } from '../../types/plant'
import { FADE } from '../../utils/motion'
import { HEALTH_LOOK } from '../../utils/plant/health'
import PotRing from './PotRing'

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
    <motion.div
      exit={FADE.exit}
      ref={(element) => {
        onElement(plant.id, element)
        return () => onElement(plant.id, null)
      }}
      aria-hidden="true"
      className="house-label house-plant-label"
    >
      <AnimatePresence initial={false}>{plant.care_due.length > 0 && <PotRing />}</AnimatePresence>
      {hasDot && <span className="gold-dot" />}
      <span
        className={`plant-tag absolute flex w-max max-w-[220px] -translate-x-1/2 -translate-y-[calc(100%+4px)] gap-[0.5em] px-1.5 py-0.5 ${isShown ? '' : 'opacity-0'}`}
      >
        <span className="min-w-0 truncate text-ink">{plant.nickname}</span>
        <span className={`shrink-0 ${health.textClass}`}>{health.label}</span>
      </span>
    </motion.div>
  )
}
