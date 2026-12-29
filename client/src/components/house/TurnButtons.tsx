import { faAngleDown, faAngleUp, faHouse, faRotateLeft, faRotateRight } from '@fortawesome/free-solid-svg-icons'
import { AnimatePresence, motion } from 'motion/react'
import { useRef } from 'react'
import { FADE } from '../../utils/motion'
import ActionIcon from '../ui/ActionIcon'

const AT_LIMIT = 'aria-disabled:[&>svg]:opacity-50 aria-disabled:cursor-not-allowed'

// isHidden: a plant or a list stands in front; the buttons fade out and leave the tab order.
type TurnButtonsProps = {
  isHidden: boolean
  turned: boolean
  atLeft: boolean
  atRight: boolean
  atAbove: boolean
  atLevel: boolean
  onTurn: (direction: -1 | 1) => void
  onTilt: (direction: -1 | 1) => void
  onReset: () => void
}

// Turning and tilting by keyboard and by click. At a limit a button stays focusable,
// says it is disabled and looks it, so focus never drops out from under the person.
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
      className={`absolute right-4 bottom-4 z-30 flex items-center gap-2 transition-opacity duration-quick ease-enter ${isHidden ? 'opacity-0' : ''}`}
    >
      <ActionIcon
        ref={turnLeftRef}
        icon={faRotateLeft}
        label="Turn left"
        size="md"
        scheme="paper"
        className={AT_LIMIT}
        aria-disabled={atLeft || undefined}
        onClick={() => !atLeft && onTurn(-1)}
      />
      <ActionIcon
        icon={faRotateRight}
        label="Turn right"
        size="md"
        scheme="paper"
        className={AT_LIMIT}
        aria-disabled={atRight || undefined}
        onClick={() => !atRight && onTurn(1)}
      />
      <ActionIcon
        icon={faAngleUp}
        label="Tilt to look from above"
        size="md"
        scheme="paper"
        className={AT_LIMIT}
        aria-disabled={atAbove || undefined}
        onClick={() => !atAbove && onTilt(-1)}
      />
      <ActionIcon
        icon={faAngleDown}
        label="Tilt to look from the side"
        size="md"
        scheme="paper"
        className={AT_LIMIT}
        aria-disabled={atLevel || undefined}
        onClick={() => !atLevel && onTilt(1)}
      />
      <AnimatePresence initial={false}>
        {turned && (
          <motion.div key="reset" {...FADE}>
            <ActionIcon icon={faHouse} label="Reset view" size="md" scheme="paper" onClick={reset} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
