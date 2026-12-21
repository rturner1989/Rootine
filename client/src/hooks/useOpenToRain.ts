import { useState } from 'react'
import type { Space, SpaceIcon, SpacePreset } from '../types/space'

type UseOpenToRainOptions = {
  icon: SpaceIcon | ''
  presets: SpacePreset[]
  space?: Space | null
}

// Where the "Open to rain" switch stands in the space dialogs. A choice counts
// only for the icon it was made on: picking another icon goes back to the
// starting position, which is the saved value when editing and the server's
// value for that icon when adding.
export function useOpenToRain({ icon, presets, space = null }: UseOpenToRainOptions) {
  const [choice, setChoice] = useState<{ icon: SpaceIcon | ''; openToRain: boolean } | null>(null)

  const iconPreset = presets.find((preset) => preset.icon === icon)
  const startingPosition = space?.open_to_rain ?? iconPreset?.open_to_rain ?? true
  const openToRain = choice?.icon === icon ? choice.openToRain : startingPosition

  function setOpenToRain(next: boolean) {
    setChoice({ icon, openToRain: next })
  }

  return { openToRain, setOpenToRain }
}
