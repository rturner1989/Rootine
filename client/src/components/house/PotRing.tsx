import { motion } from 'motion/react'
import { FADE } from '../../utils/motion'

// The pulsing ring under the pot of a plant that needs care, where the stage
// says the pot stands (--to-base, --to-plant). Inside an AnimatePresence it
// fades out once the plant has been cared for.
export default function PotRing() {
  return (
    <motion.span
      aria-hidden="true"
      exit={FADE.exit}
      className="care-ring absolute top-[var(--to-base)] left-[var(--to-plant,0px)] -translate-x-1/2 -translate-y-1/2"
    />
  )
}
