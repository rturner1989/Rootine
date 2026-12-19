import { motion } from 'motion/react'
import type { ReactNode } from 'react'
import { MORPH } from '../../utils/motion'
import Card from '../ui/Card'

const MotionCard = motion.create(Card)

const SHELL =
  'flex flex-col gap-4 p-6 w-full max-w-[820px] mx-auto rounded-md shadow-warm-md flex-none min-h-0 h-[600px] text-center'

// `borderRadius` lives on style (not the class) so framer can animate it
// independently of the layout scale — otherwise rect interpolation scales
// the corners visually, making them look rounder mid-morph.
const RADIUS_STYLE = { borderRadius: 14 }

export type WizardCardProps = {
  children?: ReactNode
}

export default function WizardCard({ children }: WizardCardProps) {
  return (
    <MotionCard layoutId="wizard-frame" transition={MORPH} style={RADIUS_STYLE} className={SHELL}>
      {children}
    </MotionCard>
  )
}
