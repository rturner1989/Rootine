import { AnimatePresence, motion, useReducedMotionConfig } from 'motion/react'
import type { ReactNode } from 'react'
import { useEffect, useId, useState } from 'react'
import { useToast } from '../../context/ToastContext'
import { ValidationError } from '../../errors/ValidationError'
import { useFormSubmit } from '../../hooks/useFormSubmit'
import {
  useArchiveSpace,
  useCreateSpace,
  useDeleteSpace,
  useSpacePresets,
  useSpaces,
  useUnarchiveSpace,
} from '../../hooks/useSpaces'
import type { Space, SpaceCategory, SpaceIcon, SpacePreset } from '../../types/space'
import { fadeOnly, TRANSITION } from '../../utils/motion'
import { getSpaceEmoji } from '../../utils/spaceIcons'
import Tile from '../form/Tile'
import SpaceFormDialog, { type SpaceFormPayload } from '../spaces/SpaceFormDialog'
import Card from '../ui/Card'
import Emphasis from '../ui/Emphasis'
import WidgetError from '../ui/errors/WidgetError'
import Heading from '../ui/Heading'
import Skeleton from '../ui/Skeleton'
import StepTip from '../wizard/StepTip'
import WizardActions from '../wizard/WizardActions'

const CATEGORY_LABELS: Record<SpaceCategory, { emoji: string; label: string }> = {
  indoor: { emoji: '🏠', label: 'Indoor' },
  outdoor: { emoji: '🌳', label: 'Outdoor' },
}

const CATEGORIES: SpaceCategory[] = ['indoor', 'outdoor']

type PendingCustomSpace = { name: string; category: SpaceCategory; icon: SpaceIcon; open_to_rain: boolean }

type Step2SpacesProps = {
  onBack: () => void
  onComplete: (spaces: Space[]) => void
}

type CategoryFieldsetProps = {
  emoji: string
  label: string
  children?: ReactNode
}

function CategoryFieldset({ emoji, label, children }: CategoryFieldsetProps) {
  return (
    <fieldset className="border-0 p-0 m-0 text-left">
      <legend className="flex items-center gap-2 eyebrow-label text-ink-soft mb-2.5">
        <span aria-hidden="true">{emoji}</span>
        {label}
      </legend>
      <div className="grid grid-cols-4 gap-2">{children}</div>
    </fieldset>
  )
}

// How many starter spaces each category has, so the tiles land where the shapes were.
const SKELETON_TILE_COUNTS = [8, 4]

function SpaceTilesSkeleton() {
  return (
    <Skeleton.Region label="Loading spaces…" className="flex flex-col gap-10">
      {SKELETON_TILE_COUNTS.map((tileCount) => (
        <div key={tileCount}>
          <Skeleton variant="line" className="w-20 mb-2.5" />
          <div className="grid grid-cols-4 gap-2">
            {Array.from({ length: tileCount }, (_, index) => index + 1).map((tileNumber) => (
              <Skeleton key={tileNumber} className="h-[47px]" />
            ))}
          </div>
        </div>
      ))}
    </Skeleton.Region>
  )
}

const TILE_MOTION = {
  initial: { opacity: 0, scale: 0.95 },
  animate: { opacity: 1, scale: 1 },
  exit: { opacity: 0, scale: 0.95, transition: TRANSITION.standardExit },
  transition: TRANSITION.standard,
}

export default function Step2Spaces({ onBack, onComplete }: Step2SpacesProps) {
  const tileMotion = useReducedMotionConfig() ? fadeOnly(TILE_MOTION) : TILE_MOTION
  const { data: savedSpaces, isError: spacesFailed, refetch: refetchSpaces } = useSpaces({ scope: 'all' })
  const allSpaces = savedSpaces ?? []
  const [selectedSpaces, setSelectedSpaces] = useState<string[]>([])
  const [hydrated, setHydrated] = useState(false)
  const [pendingCustom, setPendingCustom] = useState<PendingCustomSpace[]>([])
  const [customDialog, setCustomDialog] = useState({ open: false, key: 0 })
  const toast = useToast()

  const { data: savedPresets, isError: presetsFailed, refetch: refetchPresets } = useSpacePresets()
  const presets = savedPresets ?? []
  // Nothing to pick until both lists are here: the saved spaces decide what a pick means.
  const isReady = Boolean(savedSpaces && savedPresets)
  const createSpace = useCreateSpace()
  const archiveSpace = useArchiveSpace()
  const unarchiveSpace = useUnarchiveSpace()
  const deleteSpace = useDeleteSpace()

  useEffect(() => {
    if (!savedSpaces || hydrated) return

    setSelectedSpaces(savedSpaces.filter((space) => !space.archived_at).map((space) => space.name))
    setHydrated(true)
  }, [savedSpaces, hydrated])

  const presetsByCategory = groupPresetsByCategory(presets)
  const customSpaces = customSpaceNames(presets, allSpaces, pendingCustom)
  const customIconByName = iconsByName(allSpaces, pendingCustom)

  // Unselected spaces count too: Continue reuses a saved space by name, which
  // would drop whatever the custom form showed.
  const takenNames = new Set([...selectedSpaces, ...allSpaces.map((space) => space.name)])

  // Unselecting archives the space, and the server refuses to archive one
  // that holds plants, so these stay selected.
  const spaceNamesWithPlants = new Set(
    allSpaces.filter((space) => !space.archived_at && space.plants_count > 0).map((space) => space.name),
  )
  const keptSelectedReasonId = useId()

  function lockedTileProps(spaceName: string) {
    if (!spaceNamesWithPlants.has(spaceName)) return {}
    return { 'aria-disabled': true, 'aria-describedby': keptSelectedReasonId }
  }

  function toggleSpace(spaceName: string) {
    if (spaceNamesWithPlants.has(spaceName)) return

    setSelectedSpaces((prev) =>
      prev.includes(spaceName) ? prev.filter((name) => name !== spaceName) : [...prev, spaceName],
    )
  }

  function handleAddCustom({ name, category, icon, open_to_rain }: SpaceFormPayload) {
    setSelectedSpaces((prev) => [...prev, name])
    setPendingCustom((prev) => [...prev, { name, category, icon, open_to_rain }])
  }

  const pendingCustomNames = new Set(pendingCustom.map((entry) => entry.name))
  const serverByName = new Map(allSpaces.map((space) => [space.name, space]))

  function canRemoveCustom(name: string) {
    if (pendingCustomNames.has(name)) return true
    const server = serverByName.get(name)
    // Server-side customs are only safely removable when no plants live in
    // them — DELETE cascades and would take user data with it. Spaces that
    // already have plants stay until Step 3 lets the user reassign or
    // remove those plants first.
    return Boolean(server && (server.plants_count ?? 0) === 0)
  }

  function handleRemoveCustom(name: string) {
    setSelectedSpaces((prev) => prev.filter((entry) => entry !== name))

    if (pendingCustomNames.has(name)) {
      setPendingCustom((prev) => prev.filter((entry) => entry.name !== name))
      return
    }

    const server = serverByName.get(name)
    if (server) {
      deleteSpace.mutate(server.id, {
        onError: (err) => toast.error(err.message ?? "Couldn't remove that space"),
      })
    }
  }

  const { submitting, handleSubmit, formRef } = useFormSubmit({
    action: async () => {
      const serverByName = new Map(allSpaces.map((space) => [space.name, space]))
      const selectedNames = new Set(selectedSpaces)
      const pendingByName = new Map(pendingCustom.map((entry) => [entry.name, entry]))

      try {
        const operations = selectedSpaces.map((spaceName) => {
          const existing = serverByName.get(spaceName)
          if (existing) {
            return existing.archived_at ? unarchiveSpace.mutateAsync(existing.id) : Promise.resolve(existing)
          }
          // The custom form offers preset names too, and what it showed wins.
          const chosenSpace = pendingByName.get(spaceName) ?? presets.find((entry) => entry.name === spaceName)
          return createSpace.mutateAsync({
            name: spaceName,
            icon: chosenSpace?.icon ?? null,
            category: chosenSpace?.category ?? 'indoor',
            open_to_rain: chosenSpace?.open_to_rain,
          })
        })

        const toArchive = allSpaces.filter((space) => !space.archived_at && !selectedNames.has(space.name))
        const archives = toArchive.map((space) => archiveSpace.mutateAsync(space.id))

        const [createdOrUnarchived] = await Promise.all([Promise.all(operations), Promise.all(archives)])
        onComplete(createdOrUnarchived.filter(Boolean))
      } catch (err) {
        if (err instanceof ValidationError) throw new Error(err.message)
        throw err
      }
    },
    errorMessage: 'Could not save spaces',
  })

  function retryLoading() {
    if (!savedSpaces) refetchSpaces()
    if (!savedPresets) refetchPresets()
  }

  function renderBody() {
    if (!isReady && (spacesFailed || presetsFailed)) {
      return <WidgetError label="Couldn't load your spaces." onRetry={retryLoading} />
    }
    if (!isReady) return <SpaceTilesSkeleton />

    return (
      <div className="flex flex-col gap-10">
        {CATEGORIES.map((category) => {
          const categoryPresets = presetsByCategory[category]
          if (!categoryPresets || categoryPresets.length === 0) return null

          const { emoji, label } = CATEGORY_LABELS[category]
          return (
            <CategoryFieldset key={category} emoji={emoji} label={label}>
              {categoryPresets.map((preset) => (
                <Tile
                  key={preset.name}
                  icon={getSpaceEmoji(preset.icon)}
                  selected={selectedSpaces.includes(preset.name)}
                  onClick={() => toggleSpace(preset.name)}
                  {...lockedTileProps(preset.name)}
                >
                  {preset.name}
                </Tile>
              ))}
            </CategoryFieldset>
          )
        })}

        {customSpaces.length > 0 && (
          <CategoryFieldset emoji="✨" label="Custom">
            <AnimatePresence initial={false}>
              {customSpaces.map((space) => (
                <motion.div key={space} {...tileMotion}>
                  <Tile
                    icon={getSpaceEmoji(customIconByName.get(space)) ?? '✨'}
                    selected={selectedSpaces.includes(space)}
                    onClick={() => toggleSpace(space)}
                    {...lockedTileProps(space)}
                    onRemove={canRemoveCustom(space) ? () => handleRemoveCustom(space) : undefined}
                    removeLabel={`Remove ${space}`}
                  >
                    {space}
                  </Tile>
                </motion.div>
              ))}
            </AnimatePresence>
          </CategoryFieldset>
        )}

        {spaceNamesWithPlants.size > 0 && (
          <p id={keptSelectedReasonId} className="text-sm text-ink-soft text-center">
            Spaces that have plants in them stay selected, so those plants keep a home.
          </p>
        )}

        <Tile
          dashed
          onClick={() => setCustomDialog((prev) => ({ open: true, key: prev.key + 1 }))}
          className="self-center"
        >
          + Name a space of your own
        </Tile>
      </div>
    )
  }

  return (
    <>
      <form ref={formRef} onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0 gap-4">
        <Card.Header divider={false}>
          <Heading
            variant="display"
            className="text-ink"
            subtitle="Name the spaces they call home. Indoor, outdoor, a bit of both — all fine."
          >
            Where do your plants <Emphasis>live?</Emphasis>
          </Heading>
          <div className="mt-4">
            <StepTip icon="🌿">Plants prefer staying put — moving them stresses them out.</StepTip>
          </div>
        </Card.Header>

        <Card.Body className="flex flex-col">{renderBody()}</Card.Body>

        <WizardActions
          onBack={onBack}
          continueDisabled={!isReady || selectedSpaces.length === 0}
          submitting={submitting}
          submittingLabel="Creating spaces…"
        />
      </form>

      <SpaceFormDialog
        key={customDialog.key}
        open={customDialog.open}
        onClose={() => setCustomDialog((prev) => ({ ...prev, open: false }))}
        onAdd={handleAddCustom}
        existingNames={takenNames}
        showEnvironment={false}
      />
    </>
  )
}

function groupPresetsByCategory(presets: SpacePreset[]): Record<SpaceCategory, SpacePreset[]> {
  const grouped: Record<SpaceCategory, SpacePreset[]> = { indoor: [], outdoor: [] }
  for (const preset of presets) {
    const bucket = grouped[preset.category]
    if (bucket) bucket.push(preset)
  }
  return grouped
}

function customSpaceNames(presets: SpacePreset[], allSpaces: Space[], pendingCustom: PendingCustomSpace[]): string[] {
  const presetNames = new Set(presets.map((preset) => preset.name))
  const serverCustomNames = allSpaces.filter((space) => !presetNames.has(space.name)).map((space) => space.name)
  const pendingNames = pendingCustom.map((entry) => entry.name)
  return Array.from(new Set([...serverCustomNames, ...pendingNames]))
}

function iconsByName(allSpaces: Space[], pendingCustom: PendingCustomSpace[]): Map<string, SpaceIcon | '' | null> {
  const iconByName = new Map<string, SpaceIcon | '' | null>()
  for (const space of allSpaces) iconByName.set(space.name, space.icon)
  for (const entry of pendingCustom) iconByName.set(entry.name, entry.icon)
  return iconByName
}
