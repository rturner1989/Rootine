import { motion } from 'motion/react'
import { Outlet, useParams } from 'react-router-dom'
import Logo from '../components/Logo'
import {
  getIntentConfig,
  LAST_STEP,
  STEP_NAMES,
  stepFromSlug,
  TOTAL_STEPS,
  visibleSteps,
} from '../components/onboarding/intentConfig'
import StepProgress from '../components/wizard/StepProgress'
import { useAuth } from '../hooks/useAuth'
import { MORPH_SETTLED, TRANSITION } from '../utils/motion'

export default function OnboardingLayout() {
  const { step: slug } = useParams()
  const step = stepFromSlug(slug)

  const { user } = useAuth()
  const intent = user?.onboarding_intent ?? null
  const intentConfig = getIntentConfig(intent)
  const skipSteps = intentConfig?.skipSteps ?? []

  const showProgress = step > 0
  const isLastStep = step === LAST_STEP
  const stepsShown = visibleSteps(intent)
  const stepNumber = stepsShown.indexOf(step) + 1

  return (
    // overflow-clip, not overflow-hidden: a hidden box can still be scrolled by
    // focus moving into a step that is mid-slide, which shifted the whole wizard
    // 200px off-centre and pushed the progress strip out of view.
    <div className="relative min-h-dvh overflow-clip bg-[image:var(--gradient-mint)]">
      <div
        aria-hidden="true"
        className="onboarding-blob onboarding-blob-mint pointer-events-none absolute w-[480px] h-[480px] -top-[180px] -right-[200px]"
      />
      <div
        aria-hidden="true"
        className="onboarding-blob onboarding-blob-sun pointer-events-none absolute w-[380px] h-[380px] -bottom-[140px] -left-[120px]"
      />

      <div className="relative z-10 min-h-dvh flex flex-col">
        <header className="flex items-center justify-between px-10 py-6">
          <Logo />
        </header>

        {/* Wrapper always renders so welcome's `<main>` doesn't reflow when
         *  the bar appears. Content fades on the welcome ↔ wizard boundary
         *  at the same rhythm as Welcome's inner step content: in once the
         *  card morph settles, out straight away. */}
        <div className="px-10 max-w-[820px] w-full mx-auto">
          <motion.div
            initial={false}
            animate={{
              opacity: showProgress ? 1 : 0,
              transition: showProgress ? { ...TRANSITION.standard, delay: MORPH_SETTLED } : TRANSITION.standardExit,
            }}
            aria-hidden={showProgress ? undefined : 'true'}
          >
            <div className="flex flex-col mb-4">
              <StepProgress step={step} total={TOTAL_STEPS - 1} skipSteps={skipSteps} />
              <p className="mt-2 text-[10px] font-extrabold text-emerald uppercase tracking-wider">
                {isLastStep
                  ? STEP_NAMES[LAST_STEP]
                  : `Step ${stepNumber} of ${stepsShown.length} · ${STEP_NAMES[step]}`}
              </p>
            </div>
          </motion.div>
        </div>

        <main className="flex-1 flex flex-col px-10 pb-10 overflow-x-hidden">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
