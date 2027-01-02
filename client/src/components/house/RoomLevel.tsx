import { AnimatePresence, motion, useReducedMotionConfig } from 'motion/react'
import { type ReactNode, type Ref, type RefObject, useEffect, useRef, useState } from 'react'
import { LEFT_BLOCK_CSS, RAIL_PX, STEPPER_PLACE_CSS } from '../../utils/house/layout'
import type { HouseRoom } from '../../utils/house/rooms'
import { keepNewest } from '../../utils/keepElement'
import { FADE, fadeOnly, TRANSITION } from '../../utils/motion'
import BackChip from './BackChip'
import Rail from './Rail'
import Stepper from './Stepper'

// rooms: in house order, the open one among them. headingRef: the open room's name.
// takesFocus: as BackChip has it. children: the open room's details.
export type RoomLevelProps = {
  ref?: Ref<HTMLDivElement>
  rooms: HouseRoom[]
  openRoomId: number
  headingRef: RefObject<HTMLHeadingElement | null>
  takesFocus: boolean
  onStep: (roomId: number) => void
  onLeave: () => void
  onOpenArchived: () => void
  children: ReactNode
}

// The first room's details rise a little, as the prototype's do; from one room's to
// the next's is a swap in place.
const RISE_IN = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, transition: TRANSITION.standardExit },
  transition: TRANSITION.large,
}

// The rail comes from its own edge, with them.
const SLIDE_IN = { ...RISE_IN, initial: { opacity: 0, x: -24 }, animate: { opacity: 1, x: 0 } }

// An open room's page. The back chip, the rail and the stepper stay as the rooms
// change beside them, so whatever was pressed keeps focus.
export default function RoomLevel({
  ref,
  rooms,
  openRoomId,
  headingRef,
  takesFocus,
  onStep,
  onLeave,
  onOpenArchived,
  children,
}: RoomLevelProps) {
  const isReducedMotion = useReducedMotionConfig() ?? false
  const detailsRef = useRef<HTMLDivElement>(null)
  const sectionRef = useRef<HTMLElement>(null)
  const index = rooms.findIndex((room) => room.id === openRoomId)
  const openRoom = rooms[index]

  // Said on a step only: the count changing under an open room is not news.
  const [stepped, setStepped] = useState({ roomId: openRoomId, announcement: '' })
  if (stepped.roomId !== openRoomId)
    setStepped({ roomId: openRoomId, announcement: `${openRoom.name}, room ${index + 1} of ${rooms.length}` })
  const isFirstRoom = stepped.announcement === ''

  // The details a step took away are still fading out with the focus they held.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the room's change is the trigger
  useEffect(() => {
    const focused = document.activeElement
    if (!detailsRef.current?.contains(focused) || sectionRef.current?.contains(focused)) return

    headingRef.current?.focus({ preventScroll: true })
  }, [openRoomId, headingRef])

  function renderSection() {
    const rise = isReducedMotion ? fadeOnly(RISE_IN) : RISE_IN
    const swap = { ...FADE, transition: TRANSITION.large }
    return (
      <motion.section
        key={openRoomId}
        ref={(section: HTMLElement | null) => keepNewest(sectionRef, section)}
        aria-label={openRoom.name}
        tabIndex={-1}
        className="absolute inset-y-0 right-0 pointer-events-auto outline-none"
        style={{ left: LEFT_BLOCK_CSS }}
        {...(isFirstRoom ? rise : swap)}
      >
        {children}
      </motion.section>
    )
  }

  return (
    <motion.div ref={ref} className="@container absolute inset-0 z-30 pointer-events-none">
      <BackChip detailsRef={detailsRef} takesFocus={takesFocus} onClick={onLeave} />
      <motion.div
        {...(isReducedMotion ? fadeOnly(SLIDE_IN) : SLIDE_IN)}
        className="absolute left-0 top-11 bottom-0 pointer-events-auto"
        style={{ width: RAIL_PX }}
      >
        <Rail rooms={rooms} openRoomId={openRoomId} onStep={onStep} onOpenArchived={onOpenArchived} />
      </motion.div>
      <motion.div {...FADE} className="absolute pointer-events-auto" style={STEPPER_PLACE_CSS}>
        <Stepper index={index} count={rooms.length} onStep={(direction) => onStep(rooms[index + direction].id)} />
      </motion.div>
      <p aria-live="polite" className="sr-only">
        {stepped.announcement}
      </p>
      <div ref={detailsRef}>
        <AnimatePresence propagate>{renderSection()}</AnimatePresence>
      </div>
    </motion.div>
  )
}
