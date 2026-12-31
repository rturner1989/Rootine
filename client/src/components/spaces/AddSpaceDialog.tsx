import { useState } from 'react'
import { useToast } from '../../context/ToastContext'
import { useAddPlant } from '../../hooks/useAddPlant'
import { useAddSpace } from '../../hooks/useAddSpace'
import { useOpenToRain } from '../../hooks/useOpenToRain'
import { useCreateSpace, useSpacePresets, useSpaces } from '../../hooks/useSpaces'
import type { Space, SpaceCategory, SpaceIcon, SpacePreset } from '../../types/space'
import { getSpaceEmoji, SPACE_ICON_OPTIONS } from '../../utils/spaceIcons'
import SegmentedControl from '../form/SegmentedControl'
import TextInput from '../form/TextInput'
import Action from '../ui/Action'
import WizardDialog, { type WizardStep } from '../wizard/WizardDialog'
import IconPicker from './IconPicker'
import OpenToRainField from './OpenToRainField'
import PresetOptions from './PresetOptions'
import SpaceEnvFields, { initEnv, type SpaceEnv } from './SpaceEnvFields'

// Two-step space-creation wizard, opened from any page (add only — edit stays the flat
// SpaceFormDialog). Identity → environment → create → optional add-plants
// hand-off to the global AddPlantDialog. Built on the generic WizardDialog.
//
// State resets via remount — AppLayout re-keys this on each open. It asks for the
// spaces and presets while still closed: Quick add arriving in an open dialog
// would make it grow.
export default function AddSpaceDialog() {
  const { isOpen, close } = useAddSpace()
  const { open: openAddPlant } = useAddPlant()
  const toast = useToast()
  const [name, setName] = useState('')
  const [category, setCategory] = useState<SpaceCategory>('indoor')
  const [icon, setIcon] = useState<SpaceIcon>(SPACE_ICON_OPTIONS[0].slug)
  const [env, setEnv] = useState<SpaceEnv>(() => initEnv(null))

  const createSpace = useCreateSpace()
  const { data: spaces = [] } = useSpaces()
  const { data: presets = [] } = useSpacePresets()
  const { openToRain, setOpenToRain } = useOpenToRain({ icon, presets })
  const existingNames = new Set(spaces.map((space) => space.name))
  const trimmed = name.trim()
  const availablePresets = presets.filter((preset) => !existingNames.has(preset.name))
  const nameError = trimmed && existingNames.has(trimmed) ? `"${trimmed}" is already in your list.` : null

  function applyPreset(preset: SpacePreset) {
    setName(preset.name)
    setCategory(preset.category)
    setIcon(preset.icon)
  }

  async function handleComplete(): Promise<Space | null> {
    try {
      return await createSpace.mutateAsync({ name: trimmed, category, icon, open_to_rain: openToRain, ...env })
    } catch {
      toast.error("Couldn't add space")
      return null
    }
  }

  const steps: WizardStep[] = [
    {
      title: 'Name your space',
      canContinue: Boolean(trimmed) && !nameError,
      content: () => (
        <>
          {availablePresets.length > 0 && (
            <PresetOptions presets={availablePresets} activeName={name} onPick={applyPreset} />
          )}
          <TextInput
            label="Name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Garage, Loft, Greenhouse…"
            error={nameError}
            autoFocus
          />
          <SegmentedControl
            label="Category"
            value={category}
            onChange={(value) => setCategory(value as SpaceCategory)}
            options={[
              { value: 'indoor', label: 'Indoor' },
              { value: 'outdoor', label: 'Outdoor' },
            ]}
          />
          <OpenToRainField category={category} checked={openToRain} onChange={setOpenToRain} />
          <IconPicker value={icon} onChange={setIcon} />
        </>
      ),
    },
    {
      title: 'Set the environment',
      continueLabel: 'Add space',
      content: () => (
        <SpaceEnvFields
          env={env}
          onChange={(key, value) => setEnv((prev) => ({ ...prev, [key]: value }) as SpaceEnv)}
        />
      ),
    },
  ]

  return (
    <WizardDialog
      open={isOpen}
      onClose={close}
      title="Add a space"
      steps={steps}
      onComplete={handleComplete}
      completion={(space) => (
        <div className="flex flex-col items-center text-center gap-2 py-4">
          <span className="text-5xl" aria-hidden="true">
            {getSpaceEmoji(space.icon)}
          </span>
          <p className="text-lg font-extrabold text-ink">{space.name} added</p>
          <p className="text-sm text-ink-soft">Want to add plants to it now?</p>
        </div>
      )}
      completionActions={(space) => (
        <>
          <Action onClick={close}>Done</Action>
          <Action
            variant="primary"
            className="ml-auto"
            onClick={() => {
              openAddPlant({ defaultSpaceId: space.id })
              close()
            }}
          >
            Add a plant
          </Action>
        </>
      )}
    />
  )
}
