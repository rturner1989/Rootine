import { useState } from 'react'
import { useToast } from '../../context/ToastContext'
import { useAddPlant } from '../../hooks/useAddPlant'
import { useOpenToRain } from '../../hooks/useOpenToRain'
import { useSpacePresets } from '../../hooks/useSpaces'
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

const EMPTY_SET: ReadonlySet<string> = new Set()

type AddSpacePayload = {
  name: string
  category: SpaceCategory
  icon: SpaceIcon
  open_to_rain: boolean
} & SpaceEnv

type AddSpaceDialogProps = {
  open: boolean
  onClose: () => void
  onAdd: (payload: AddSpacePayload) => Promise<Space>
  existingNames?: ReadonlySet<string>
}

// Two-step space-creation wizard for House (add only — edit stays the flat
// SpaceFormDialog). Identity → environment → create → optional add-plants
// hand-off to the global AddPlantDialog. Built on the generic WizardDialog.
//
// State resets via remount — House re-keys this on each open.
export default function AddSpaceDialog({ open, onClose, onAdd, existingNames = EMPTY_SET }: AddSpaceDialogProps) {
  const { open: openAddPlant } = useAddPlant()
  const toast = useToast()
  const [name, setName] = useState('')
  const [category, setCategory] = useState<SpaceCategory>('indoor')
  const [icon, setIcon] = useState<SpaceIcon>(SPACE_ICON_OPTIONS[0].slug)
  const [env, setEnv] = useState<SpaceEnv>(() => initEnv(null))

  const { data: presets = [] } = useSpacePresets({ enabled: open })
  const { openToRain, setOpenToRain } = useOpenToRain({ icon, presets })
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
      return await onAdd({ name: trimmed, category, icon, open_to_rain: openToRain, ...env })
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
      open={open}
      onClose={onClose}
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
          <Action variant="secondary" onClick={onClose}>
            Done
          </Action>
          <Action
            variant="primary"
            className="ml-auto"
            onClick={() => {
              openAddPlant({ defaultSpaceId: space.id })
              onClose()
            }}
          >
            Add a plant
          </Action>
        </>
      )}
    />
  )
}
