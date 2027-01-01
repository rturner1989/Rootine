import { faAngleDown, faAngleUp, faHouse, faRotateLeft, faRotateRight } from '@fortawesome/free-solid-svg-icons'
import { AnimatePresence, motion } from 'motion/react'
import { useRef } from 'react'
import type { Direction } from '../../utils/house/stepping'
import { FADE } from '../../utils/motion'
import ActionIcon from '../ui/ActionIcon'

// isHidden: a plant stands in front; the buttons fade out and leave the tab order.
type TurnButtonsProps = {
  isHidden: boolean
  turned: boolean
  atLeft: boolean
  atRight: boolean
  atAbove: boolean
  atLevel: boolean
  onTurn: (direction: Direction) => void
  onTilt: (direction: Direction) => void
  onReset: () => void
}

// Turning and tilting by keyboard and by click.
export default function TurnButtons({
  isHidden,
  turned,
  atLeft,
  atRight,
  atAbove,
  atLevel,
  onTurn,
  onTilt,
  onReset,
}: TurnButtonsProps) {
  const turnLeftRef = useRef<HTMLButtonElement>(null)

  function reset(event: React.MouseEvent) {
    const hadFocus = event.currentTarget === document.activeElement
    onReset()
    if (hadFocus) turnLeftRef.current?.focus()
  }

  return (
    // biome-ignore lint/a11y/useSemanticElements: buttons that turn a drawing, not form controls; a fieldset is for a form
    <div
      role="group"
      aria-label="Move the house"
      inert={isHidden}
      className="house-overlay house-turn absolute right-4 bottom-4 z-30 flex items-center gap-2"
    >
      <ActionIcon
        ref={turnLeftRef}
        icon={faRotateLeft}
        label="Turn left"
        size="md"
        isAtLimit={atLeft}
        onClick={() => onTurn(-1)}
      />
      <ActionIcon icon={faRotateRight} label="Turn right" size="md" isAtLimit={atRight} onClick={() => onTurn(1)} />
      <ActionIcon
        icon={faAngleUp}
        label="Tilt to look from above"
        size="md"
        isAtLimit={atAbove}
        onClick={() => onTilt(-1)}
      />
      <ActionIcon
        icon={faAngleDown}
        label="Tilt to look from the side"
        size="md"
        isAtLimit={atLevel}
        onClick={() => onTilt(1)}
      />
      <AnimatePresence initial={false}>
        {turned && (
          <motion.div key="reset" {...FADE}>
            <ActionIcon icon={faHouse} label="Reset view" size="md" onClick={reset} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
