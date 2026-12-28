import Heading from '../../ui/Heading'
import ToggleChip from '../../ui/ToggleChip'
import { DIFFICULTY_OPTIONS, type EncyclopediaFilterState, LIGHT_OPTIONS } from './config'

export type FieldsProps = {
  draft: EncyclopediaFilterState
  toggleValue: (axisId: string, value: unknown) => void
  setValue: (key: string, value: unknown) => void
}

type FilterOption = { value: string; label: string; emoji: string }

// The three Encyclopedia filter sections — Pet safety (single toggle),
// Difficulty and Light (multi chips) — shared by the popover and dialog
// panels via FilterControl's renderFields slot.
function Fields({ draft, toggleValue, setValue }: FieldsProps) {
  return (
    <>
      <Heading as="h5" variant="eyebrow" className="text-ink-softer mb-2">
        Pet safety
      </Heading>
      <ToggleChip
        role="switch"
        pressed={draft.petSafe === true}
        onClick={() => setValue('petSafe', draft.petSafe === true ? null : true)}
        icon="🐾"
      >
        Pet-safe only
      </ToggleChip>

      <Heading as="h5" variant="eyebrow" className="text-ink-softer mb-2 mt-4">
        Difficulty
      </Heading>
      <div className="flex flex-wrap gap-1">
        {DIFFICULTY_OPTIONS.map((option) => renderChip('difficulty', option, draft.difficulty, toggleValue))}
      </div>

      <Heading as="h5" variant="eyebrow" className="text-ink-softer mb-2 mt-4">
        Light
      </Heading>
      <div className="flex flex-wrap gap-1">
        {LIGHT_OPTIONS.map((option) => renderChip('light', option, draft.light, toggleValue))}
      </div>
    </>
  )
}

function renderChip(
  axisId: 'difficulty' | 'light',
  option: FilterOption,
  activeValues: string[],
  toggleValue: (axisId: string, value: unknown) => void,
) {
  const selected = activeValues.includes(option.value)
  return (
    <ToggleChip
      key={option.value}
      pressed={selected}
      onClick={() => toggleValue(axisId, option.value)}
      icon={option.emoji}
    >
      {option.label}
    </ToggleChip>
  )
}

export default Fields
