import type { Plant } from '../../../types/plant'
import DateInput from '../../form/DateInput'
import Heading from '../../ui/Heading'
import ToggleChip from '../../ui/ToggleChip'
import { DATE_PRESETS, FILTER_KINDS, type JournalFilters, KIND_EMOJI, KIND_LABEL, presetRange } from './config'
import PlantThumb from './PlantThumb'

export type FieldsProps = {
  plants?: Plant[]
  draft: JournalFilters
  toggleValue: (axisId: string, value: unknown) => void
  setValue: (key: string, value: unknown) => void
  hidePlants?: boolean
  hideKinds?: boolean
}

// The three filter sections — Plants / Event types / Date — shared by the
// popover and dialog panels. `hidePlants` (Plant Detail journal) and
// `hideKinds` (Photos tab) drop the irrelevant sections.
function Fields({ plants, draft, toggleValue, setValue, hidePlants = false, hideKinds = false }: FieldsProps) {
  function handlePreset(preset: (typeof DATE_PRESETS)[number]) {
    const range = presetRange(preset)
    setValue('dateFrom', range.dateFrom)
    setValue('dateTo', range.dateTo)
  }

  return (
    <>
      {!hidePlants && (
        <>
          <Heading as="h5" variant="eyebrow" className="text-ink-softer mb-2">
            Plants
          </Heading>
          <div className="flex flex-wrap gap-1">
            {(plants ?? []).map((plant) => {
              const selected = draft.plantIds.includes(plant.id)
              return (
                <ToggleChip
                  key={plant.id}
                  pressed={selected}
                  onClick={() => toggleValue('plantIds', plant.id)}
                  avatar={<PlantThumb src={plant.species?.image_url} />}
                >
                  <span className="truncate max-w-[120px]">{plant.nickname}</span>
                </ToggleChip>
              )
            })}
            {plants?.length === 0 && <span className="text-xs text-ink-softer italic">No plants yet</span>}
          </div>
        </>
      )}

      {!hideKinds && (
        <>
          <Heading as="h5" variant="eyebrow" className={`text-ink-softer mb-2 ${hidePlants ? '' : 'mt-4'}`}>
            Event types
          </Heading>
          <div className="flex flex-wrap gap-1">
            {FILTER_KINDS.map((kind) => {
              const selected = draft.kinds.includes(kind)
              return (
                <ToggleChip
                  key={kind}
                  pressed={selected}
                  onClick={() => toggleValue('kinds', kind)}
                  icon={KIND_EMOJI[kind]}
                >
                  {KIND_LABEL[kind]}
                </ToggleChip>
              )
            })}
          </div>
        </>
      )}

      <Heading as="h5" variant="eyebrow" className={`text-ink-softer mb-2 ${hidePlants && hideKinds ? '' : 'mt-4'}`}>
        Date
      </Heading>
      <div className="flex flex-wrap gap-1">
        {DATE_PRESETS.map((preset) => {
          const range = presetRange(preset)
          const selected = (draft.dateFrom ?? null) === range.dateFrom && (draft.dateTo ?? null) === range.dateTo
          return (
            <ToggleChip key={preset.id} pressed={selected} onClick={() => handlePreset(preset)}>
              {preset.label}
            </ToggleChip>
          )
        })}
      </div>
      <div className="grid grid-cols-1 gap-2 mt-2">
        <DateInput
          label="From"
          size="sm"
          value={draft.dateFrom ?? ''}
          max={draft.dateTo ?? undefined}
          onChange={(event) => setValue('dateFrom', event.target.value)}
        />
        <DateInput
          label="To"
          size="sm"
          value={draft.dateTo ?? ''}
          min={draft.dateFrom ?? undefined}
          onChange={(event) => setValue('dateTo', event.target.value)}
        />
      </div>
    </>
  )
}

export default Fields
