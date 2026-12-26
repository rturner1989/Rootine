import type { FormEvent } from 'react'
import { usePlants } from '../../hooks/usePlants'
import type { JournalEntry } from '../../types/journal'
import type { Plant } from '../../types/plant'
import { groupEntriesByDay } from '../../utils/journal/grouping'
import DayGroup from '../journal/DayGroup'
import Card from '../ui/Card'
import Emphasis from '../ui/Emphasis'
import FileTabs, { type FileTab } from '../ui/FileTabs'
import Heading from '../ui/Heading'
import StepTip from '../wizard/StepTip'
import WizardActions from '../wizard/WizardActions'

const TABS: FileTab[] = [
  { id: 'entries', label: 'Journal entries' },
  { id: 'photos', label: 'Photos' },
]

const HOUR_MS = 3_600_000
const DAY_MS = 24 * HOUR_MS

type JournalPlant = NonNullable<JournalEntry['plant']>

function journalPlantFor(plant: Plant | undefined): JournalPlant {
  if (!plant) return { id: 0, nickname: 'Monty', species: null }

  const species = plant.species
    ? { id: plant.species.id, common_name: plant.species.common_name, personality: plant.species.personality }
    : null
  return { id: plant.id, nickname: plant.nickname, species }
}

function buildPreviewEntries(plant: JournalPlant): JournalEntry[] {
  const now = Date.now()
  const at = (offsetMs: number) => new Date(now + offsetMs).toISOString()

  return [
    { kind: 'feed', id: 'preview-feed', occurred_at: at(0), plant, notes: null, narration: null },
    {
      kind: 'photo',
      id: 'preview-photo',
      occurred_at: at(-2 * DAY_MS),
      plant,
      caption: 'New leaf unfurling',
      image_url: null,
    },
    { kind: 'water', id: 'preview-water', occurred_at: at(-3 * DAY_MS), plant, notes: null, narration: null },
    {
      kind: 'achievement',
      id: 'preview-achievement',
      occurred_at: at(-6 * DAY_MS),
      label: 'First plant added',
      emoji: '🌱',
      plant,
    },
    { kind: 'acquisition', id: 'preview-acquisition', occurred_at: at(-6 * DAY_MS - HOUR_MS), plant },
  ]
}

type Step6JournalProps = {
  onBack: () => void
  onContinue: () => void
}

export default function Step6Journal({ onBack, onContinue }: Step6JournalProps) {
  const { data: plants = [] } = usePlants()
  const plant = journalPlantFor(plants[0])
  const dayGroups = groupEntriesByDay(buildPreviewEntries(plant))

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onContinue()
  }

  return (
    <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0 gap-4">
      <Card.Header divider={false}>
        <Heading
          variant="display"
          className="text-ink"
          subtitle="Your greenhouse's living record. Every watering, feed, photo and milestone lands here on its own."
        >
          Meet the <Emphasis>journal</Emphasis>
        </Heading>
        <div className="mt-4">
          <StepTip icon="🌿">Plants notice what you do — the journal's where you notice back.</StepTip>
        </div>
      </Card.Header>

      <Card.Body className="flex flex-col overflow-hidden">
        <figure className="flex flex-col min-h-0 text-left">
          <figcaption className="sr-only">
            A preview of the journal after a week: {plant.nickname} joining your collection, a first achievement, a
            watering, a photo and a feed.
          </figcaption>
          <div inert className="flex flex-col min-h-0">
            <FileTabs tabs={TABS} activeId="entries" label="Journal preview">
              <FileTabs.Panel className="!shadow-none !p-0 flex flex-col overflow-hidden">
                {dayGroups.map((group, index) => (
                  <DayGroup
                    key={group.dayKey}
                    relativeLabel={group.relativeLabel}
                    dateLabel={group.dateLabel}
                    entries={group.entries}
                    isFirst={index === 0}
                  />
                ))}
              </FileTabs.Panel>
            </FileTabs>
          </div>
        </figure>
      </Card.Body>

      <WizardActions onBack={onBack} continueLabel="Continue →" />
    </form>
  )
}
