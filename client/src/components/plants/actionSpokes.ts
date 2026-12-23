import type { RadialWheelSpoke } from '../ui/RadialWheel'

// Six spokes match RadialWheel's SIX_SPOKE_SWEEPS preset (12/6 + 2/4/8/10).
// The two disabled ones show what is coming, and keep the layout from having
// to be rebalanced when it arrives.
export const PLANT_ACTION_SPOKES: RadialWheelSpoke[] = [
  { id: 'water', icon: '💧', label: 'Water' },
  { id: 'feed', icon: '🌱', label: 'Feed' },
  { id: 'photo', icon: '📷', label: 'Photo' },
  { id: 'doctor', icon: '🩺', label: 'Doctor' },
  { id: 'note', icon: '📝', label: 'Note', disabled: true, disabledReason: 'Coming soon' },
  { id: 'move', icon: '🪴', label: 'Move', disabled: true, disabledReason: 'Coming soon' },
]
