import type { Variants } from 'motion/react'
import { AnimatePresence, motion } from 'motion/react'
import { Outlet, useLocation } from 'react-router-dom'
import AuthMarketing from '../components/auth/AuthMarketing'
import { INSTANT_EXIT, TRANSITION } from '../utils/motion'

// The old form goes at once, then the new one fades in.
const variants: Variants = {
  enter: { opacity: 0 },
  center: { opacity: 1, transition: TRANSITION.large },
  exit: { opacity: 1, transition: { duration: INSTANT_EXIT } },
}

export default function AuthLayout() {
  const location = useLocation()

  return (
    <div className="h-dvh grid grid-cols-2">
      <aside className="flex bg-[image:var(--gradient-forest-marketing)] text-paper relative overflow-hidden">
        <AuthMarketing />
      </aside>

      <div className="relative min-h-0 h-full overflow-hidden">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={location.pathname}
            variants={variants}
            initial="enter"
            animate="center"
            exit="exit"
            className="absolute inset-0 flex flex-col"
          >
            <Outlet />
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  )
}
