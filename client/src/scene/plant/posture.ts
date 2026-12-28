import type { HealthState } from '../../types/plant'
import type { Personality } from '../../types/species'

// What a shape is drawn from:
//   droop          0 standing well, 1 the model's full collapse
//   dryLeaves      how many leaves have yellowed
//   hasShoot       a fresh new leaf
//   lean           radians the whole plant tips toward the front-left
//   hasFallenLeaf  a dropped piece beside the pot: a leaf, a blade, a leaf
//                  ball or a cactus tip, by shape
export type Posture = {
  droop: number
  dryLeaves: number
  hasShoot: boolean
  lean: number
  hasFallenLeaf: boolean
}

type StateLook = Pick<Posture, 'droop' | 'dryLeaves' | 'hasShoot'>

const STATE_LOOKS: Record<HealthState, StateLook> = {
  thriving: { droop: 0, dryLeaves: 0, hasShoot: false },
  watchful: { droop: 0.2, dryLeaves: 0, hasShoot: false },
  thirsty: { droop: 0.55, dryLeaves: 0, hasShoot: false },
  struggling: { droop: 0.95, dryLeaves: 2, hasShoot: false },
  recovering: { droop: 0.1, dryLeaves: 1, hasShoot: true },
}

const DROOP_SCALE: Record<Personality, number> = {
  dramatic: 1.35,
  needy: 1,
  chill: 0.7,
  prickly: 0.3,
  stoic: 0.15,
}

const NEEDY_LEAN = 0.3
const STOIC_EARLY_DRY_LEAVES = 1

// Thriving looks the same for every nature. Dry leaves and the new shoot show
// in full whatever the nature, so a stoic plant that is struggling never looks
// thriving.
export function postureFor(healthState: HealthState, personality: Personality): Posture {
  const look = STATE_LOOKS[healthState]
  if (healthState === 'thriving') return { ...look, lean: 0, hasFallenLeaf: false }

  const isStoicEarly = personality === 'stoic' && healthState === 'thirsty'
  const dryLeaves = isStoicEarly ? STOIC_EARLY_DRY_LEAVES : look.dryLeaves
  const lean = personality === 'needy' ? NEEDY_LEAN : 0
  return {
    droop: Math.min(1, look.droop * DROOP_SCALE[personality]),
    dryLeaves,
    hasShoot: look.hasShoot,
    lean,
    hasFallenLeaf: personality === 'dramatic' && (healthState === 'thirsty' || healthState === 'struggling'),
  }
}
