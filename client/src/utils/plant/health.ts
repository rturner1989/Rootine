import type { HealthState } from '../../types/plant'

// A health state in a word and the colour it is written in, wherever a plant's
// state is shown: its tile on the Simple view and its button on the house.
export const HEALTH_LOOK: Record<HealthState, { label: string; textClass: string }> = {
  thriving: { label: 'Thriving', textClass: 'text-emerald' },
  watchful: { label: 'Watchful', textClass: 'text-sunshine-deep' },
  thirsty: { label: 'Thirsty', textClass: 'text-sunshine-deep' },
  struggling: { label: 'Struggling', textClass: 'text-coral-deep' },
  recovering: { label: 'Recovering', textClass: 'text-emerald' },
}
