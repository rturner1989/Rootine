import { AnimatePresence, motion, useReducedMotionConfig } from 'motion/react'
import { useEffect, useState } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  getIntentConfig,
  nextVisibleStep,
  pathForStep,
  previousVisibleStep,
  resumeStep,
  stepFromSlug,
} from '../components/onboarding/intentConfig'
import Step0Welcome from '../components/onboarding/Step0Welcome'
import Step1Intent from '../components/onboarding/Step1Intent'
import Step2Spaces from '../components/onboarding/Step2Spaces'
import Step3Plants from '../components/onboarding/Step3Plants'
import Step4Environment from '../components/onboarding/Step4Environment'
import Step5Stakes from '../components/onboarding/Step5Stakes'
import Step6Journal from '../components/onboarding/Step6Journal'
import Step7Done from '../components/onboarding/Step7Done'
import Skeleton from '../components/ui/Skeleton'
import WizardCard from '../components/wizard/WizardCard'
import { useToast } from '../context/ToastContext'
import { useAuth } from '../hooks/useAuth'
import { usePlants } from '../hooks/usePlants'
import { useSpaces } from '../hooks/useSpaces'
import { useSpeciesSearch } from '../hooks/useSpecies'
import { useVisit } from '../hooks/useVisit'
import type { OnboardingIntent } from '../types/user'
import { MORPH_HOLD, MORPH_SETTLED, TRANSITION } from '../utils/motion'

const STEP_TILE_PLACEHOLDERS = [1, 2, 3, 4]

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback
}

// Rendered inside WizardCard rather than in place of the wizard, so the card
// frame and progress strip hold still while a resumed step's spaces load.
function renderStepLoading() {
  return (
    <Skeleton.Region label="Loading your spaces…" className="flex-1 flex flex-col items-center gap-4 min-h-0">
      <Skeleton variant="line" className="h-8 w-1/2 mt-2" />
      <Skeleton variant="line" className="w-2/3" />
      <div className="w-full grid grid-cols-2 gap-3 mt-4">
        {STEP_TILE_PLACEHOLDERS.map((placeholder) => (
          <Skeleton key={placeholder} className="h-20" />
        ))}
      </div>
      <div className="w-full mt-auto flex justify-between">
        <Skeleton variant="round" className="h-10 w-24" />
        <Skeleton variant="round" className="h-10 w-32" />
      </div>
    </Skeleton.Region>
  )
}

const WIZARD_NAVIGATION = { fromWizard: true }

// prop-drilling-ignore handleBack: every step is handed its own way back and forward, and draws its own buttons
export default function Welcome() {
  const { step: slug } = useParams()
  const step = stepFromSlug(slug)
  const location = useLocation()

  const navigate = useNavigate()
  const { user, updateUser, markOnboarded } = useAuth()
  const { arrive } = useVisit()
  const toast = useToast()
  const shouldReduceMotion = useReducedMotionConfig()

  const intent = user?.onboarding_intent ?? null
  const intentConfig = getIntentConfig(intent)

  const [finishing, setFinishing] = useState(false)

  const { data: createdPlants = [] } = usePlants()

  useEffect(() => {
    if (user?.onboarded) {
      navigate('/', { replace: true })
    }
  }, [user?.onboarded, navigate])

  const { data: existingSpaces } = useSpaces({ enabled: !user?.onboarded })
  useSpeciesSearch('')

  // Marks moves made inside the wizard, so Back to Step 0 isn't mistaken
  // for someone opening /welcome fresh.
  function goToStep(target: number) {
    navigate(pathForStep(target), { state: WIZARD_NAVIGATION })
  }

  // Only ever moves forward, so stepping back to change an answer doesn't
  // lose the furthest point to resume from.
  async function persistStepReached(target: number) {
    if (target <= (user?.onboarding_step_reached ?? 0)) return

    try {
      await updateUser({ onboarding_step_reached: target })
    } catch (err) {
      toast.error(errorMessage(err, "Couldn't save your progress — try again."))
    }
  }

  function handleNext() {
    const target = nextVisibleStep(step, intent)
    if (target === step) return
    goToStep(target)
    persistStepReached(target)
  }

  function handleBack() {
    goToStep(previousVisibleStep(step, intent))
  }

  async function handleSetIntent(chosenIntent: OnboardingIntent) {
    const target = nextVisibleStep(step, chosenIntent)
    const stepReached = Math.max(target, user?.onboarding_step_reached ?? 0)
    try {
      await updateUser({ onboarding_intent: chosenIntent, onboarding_step_reached: stepReached })
      goToStep(target)
    } catch (err) {
      toast.error(errorMessage(err, "Couldn't save your intent — try again."))
    }
  }

  async function handleFinish() {
    const route = intentConfig?.completionRoute ?? '/'
    const completionNote = intentConfig?.completionNote
    setFinishing(true)
    try {
      await markOnboarded()
      // Again, for someone who reloaded part-way through setup.
      arrive()
      localStorage.setItem('plantcare_tour_pending', 'true')
      navigate(route, { replace: true })
      if (completionNote) toast.info(completionNote)
    } catch (err) {
      toast.error(errorMessage(err, "Couldn't finish setup — please try again"))
      setFinishing(false)
    }
  }

  const needsSpaces = step === 2 || step === 3 || step === 4

  function renderStep() {
    if (needsSpaces && existingSpaces === undefined) return renderStepLoading()
    if (step === 0) return <Step0Welcome onNext={handleNext} />
    if (step === 1) return <Step1Intent initialIntent={intent} onBack={handleBack} onContinue={handleSetIntent} />
    if (step === 2) return <Step2Spaces onBack={handleBack} onComplete={handleNext} />
    if (step === 3) return <Step3Plants availableSpaces={existingSpaces} onBack={handleBack} onComplete={handleNext} />
    if (step === 4) return <Step4Environment onBack={handleBack} onContinue={handleNext} />
    if (step === 5) return <Step5Stakes onBack={handleBack} onContinue={handleNext} />
    if (step === 6) return <Step6Journal onBack={handleBack} onContinue={handleNext} />
    if (step === 7) return <Step7Done createdPlants={createdPlants} onFinish={handleFinish} finishing={finishing} />

    return null
  }

  const stepReached = user?.onboarding_step_reached ?? 0
  const openedFresh = slug === undefined && location.state?.fromWizard !== true
  if (openedFresh && stepReached > 0 && !user?.onboarded) {
    return <Navigate to={pathForStep(resumeStep(stepReached, intent))} replace />
  }

  // Under reduced motion the card morph snaps, so nothing waits for it.
  const afterMorph = shouldReduceMotion ? 0 : MORPH_SETTLED
  const isWelcome = step === 0

  return (
    <div className="relative flex-1 flex flex-col items-center justify-center w-full">
      {/* Welcome ↔ wizard handoff: children fade → layoutId morph → step
       *  content fades. Mirror sequence on Back. No `mode="wait"` on outer
       *  AnimatePresence — layoutId needs both branches alive so framer can
       *  read the source rect. Branches absolute-overlay so they don't fight
       *  for layout while concurrent. */}
      <AnimatePresence initial={false}>
        {isWelcome ? (
          <motion.div
            key="welcome"
            initial={{ opacity: 1 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 1, transition: { duration: MORPH_HOLD } }}
            className="absolute inset-0 flex flex-col items-center justify-center w-full"
          >
            {renderStep()}
          </motion.div>
        ) : (
          <motion.div
            key="wizard"
            initial={{ opacity: 1 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 1, transition: { duration: MORPH_HOLD } }}
            className="absolute inset-0 flex flex-col items-center justify-center w-full"
          >
            <WizardCard>
              {/* Outer fade tracks the wizard ↔ welcome boundary: on first
               *  mount the wrapper fades in *after* the layoutId morph
               *  (MORPH_SETTLED). On Back, animate target flips to 0 and
               *  content fades *before* the morph starts (delay 0). The
               *  inner AnimatePresence still handles step 1↔7 crossfades. */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ ...TRANSITION.standard, delay: afterMorph }}
                exit={{ opacity: 0, transition: TRANSITION.standardExit }}
                className="flex-1 flex flex-col min-h-0"
              >
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={step}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0, transition: TRANSITION.standardExit }}
                    transition={TRANSITION.standard}
                    className="flex-1 flex flex-col min-h-0"
                  >
                    {renderStep()}
                  </motion.div>
                </AnimatePresence>
              </motion.div>
            </WizardCard>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
