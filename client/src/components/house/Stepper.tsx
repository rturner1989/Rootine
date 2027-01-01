import { faAngleDown, faAngleUp } from '@fortawesome/free-solid-svg-icons'
import type { Direction } from '../../utils/house/stepping'
import ActionIcon from '../ui/ActionIcon'

export type StepperProps = {
  index: number
  count: number
  onStep: (direction: Direction) => void
}

// Up and down, as the rail lists the rooms and as the wheel steps through them.
export default function Stepper({ index, count, onStep }: StepperProps) {
  return (
    <div className="flex items-center justify-center gap-2 text-xs font-bold text-ink-soft">
      <ActionIcon icon={faAngleUp} label="Previous room" size="md" isAtLimit={index === 0} onClick={() => onStep(-1)} />
      <span className="min-w-24 text-center">
        Room {index + 1} of {count}
      </span>
      <ActionIcon
        icon={faAngleDown}
        label="Next room"
        size="md"
        isAtLimit={index === count - 1}
        onClick={() => onStep(1)}
      />
    </div>
  )
}
