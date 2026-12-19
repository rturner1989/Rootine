import { motion, useReducedMotionConfig } from 'motion/react'
import { MORPH, MORPH_SETTLED, TRANSITION } from '../../utils/motion'
import Action from '../ui/Action'
import Card from '../ui/Card'
import Emphasis from '../ui/Emphasis'
import Heading from '../ui/Heading'
import Preheading from '../ui/Preheading'

const PORTRAIT_URL = '/onboarding/monstera.webp'

const MotionCard = motion.create(Card)

type Step0WelcomeProps = {
  onNext: () => void
}

// Children mirror their entry/exit so the welcome ↔ wizard transition
// reverses cleanly on Back. Entry delays line up with the layoutId morph
// settling: the card finishes shrinking back into place, then image, text
// and caption fade in a beat apart. Reduced motion has no morph to wait
// for, so everything shows at once.
const AFTER_MORPH = { text: MORPH_SETTLED, image: MORPH_SETTLED - 0.05, caption: MORPH_SETTLED + 0.1 }
const AT_ONCE = { text: 0, image: 0, caption: 0 }

function textVariants(delay: number) {
  return {
    initial: { x: -40, opacity: 0 },
    animate: { x: 0, opacity: 1, transition: { ...TRANSITION.large, delay } },
    exit: { x: -40, opacity: 0, transition: TRANSITION.largeExit },
  }
}

function imageVariants(delay: number) {
  return {
    initial: { opacity: 0, scale: 0.9 },
    animate: { opacity: 1, scale: 1, transition: { ...TRANSITION.large, delay } },
    exit: { opacity: 0, scale: 0.9, transition: TRANSITION.largeExit },
  }
}

function captionVariants(delay: number) {
  return {
    initial: { opacity: 0, y: -8 },
    animate: { opacity: 1, y: 0, transition: { ...TRANSITION.large, delay } },
    exit: { opacity: 0, y: -8, transition: TRANSITION.largeExit },
  }
}

export default function Step0Welcome({ onNext }: Step0WelcomeProps) {
  const entryDelay = useReducedMotionConfig() ? AT_ONCE : AFTER_MORPH

  return (
    <section
      aria-labelledby="welcome-heading"
      className="flex-1 grid grid-cols-2 items-center gap-16 max-w-[1100px] w-full mx-auto py-12"
    >
      <motion.div variants={textVariants(entryDelay.text)} initial="initial" animate="animate" exit="exit">
        <Preheading className="mb-4">Begin here</Preheading>

        <Heading id="welcome-heading" variant="display-xl" className="text-ink mb-5">
          Say hello to <Emphasis className="block">your greenhouse.</Emphasis>
        </Heading>

        <p className="text-sm leading-relaxed text-ink-soft max-w-[400px] mb-5">
          <span className="step0-dropcap">A</span>
          place for every plant you've met. Water, feed, notice. Watch them grow. Write a little. Forget sometimes —
          it's allowed.
        </p>

        <div className="flex items-center gap-4 mt-4">
          <Action variant="primary" onClick={onNext}>
            Let's meet them →
          </Action>
          <span className="font-display italic text-[13px] text-ink-soft">takes about two minutes</span>
        </div>
      </motion.div>

      <figure className="relative w-[360px] h-[460px] mx-auto m-0">
        <MotionCard
          layoutId="wizard-frame"
          transition={MORPH}
          // biome-ignore lint/plugin: Motion only scale-corrects a layoutId morph's radius when it is set in style
          style={{ borderRadius: 14 }}
          className="absolute inset-0 p-1.5"
        >
          <motion.img
            src={PORTRAIT_URL}
            alt=""
            className="w-full h-full object-contain"
            variants={imageVariants(entryDelay.image)}
            initial="initial"
            animate="animate"
            exit="exit"
          />
        </MotionCard>

        <motion.figcaption
          variants={captionVariants(entryDelay.caption)}
          initial="initial"
          animate="animate"
          exit="exit"
          className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-paper px-4 py-2 rounded-full shadow-warm-sm flex items-center gap-2 z-10 whitespace-nowrap"
        >
          <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-leaf" />
          <em className="font-display italic font-normal text-xs text-ink">Monstera deliciosa</em>
        </motion.figcaption>
      </figure>
    </section>
  )
}
