import { useUndoRain } from '../../hooks/useUndoRain'
import type { JournalEntry, JournalKind, RainJournalEntry } from '../../types/journal'
import { pluralize } from '../../utils/pluralize'
import PlantAvatar from '../plants/Avatar'
import Action from '../ui/Action'
import { KIND_EMOJI } from './filter/config'

const KIND_SCHEME: Record<JournalKind, string> = {
  water: 'bg-sky text-frost-deep',
  feed: 'bg-mint text-emerald',
  photo: 'bg-paper-deep text-ink',
  achievement: 'bg-sunshine text-ink',
  acquisition: 'bg-mint text-emerald',
  note: 'bg-paper-deep text-ink',
  measurement: 'bg-paper-deep text-ink',
  problem: 'bg-coral/15 text-coral-deep',
  repotted: 'bg-paper-deep text-ink',
  cutting: 'bg-paper-deep text-ink',
  pruned: 'bg-paper-deep text-ink',
  treated: 'bg-paper-deep text-ink',
  rain: 'bg-sky text-sky-deep',
}

function primaryLineFor(entry: JournalEntry): string {
  switch (entry.kind) {
    case 'water':
      return `Watered ${entry.plant.nickname}`
    case 'feed':
      return `Fed ${entry.plant.nickname}`
    case 'photo':
      return `Added a photo of ${entry.plant.nickname}`
    case 'achievement':
      return entry.label
    case 'acquisition':
      return `Added ${entry.plant.nickname} to your collection`
    case 'note':
      return entry.plant ? `Wrote about ${entry.plant.nickname}` : 'Wrote an entry'
    case 'measurement':
      return `Measured ${entry.plant.nickname}`
    case 'problem':
      return `Something looks wrong with ${entry.plant.nickname}`
    case 'repotted':
      return `Repotted ${entry.plant.nickname}`
    case 'cutting':
      return `Took a cutting from ${entry.plant.nickname}`
    case 'pruned':
      return `Pruned ${entry.plant.nickname}`
    case 'treated':
      return `Treated ${entry.plant.nickname}`
    case 'rain': {
      const [onlyPlant] = entry.plants
      return entry.plants.length === 1 && onlyPlant
        ? `Rain watered ${onlyPlant.nickname}`
        : `Rain watered ${pluralize(entry.plants.length, 'plant')}`
    }
  }
}

function joinParts(parts: (string | number | false | null)[]): string | null {
  return parts.filter(Boolean).join(' · ') || null
}

function secondaryFor(entry: JournalEntry): string | null {
  switch (entry.kind) {
    case 'water':
    case 'feed':
      return entry.notes || null
    case 'photo':
      return entry.caption || null
    case 'achievement':
      return entry.plant?.nickname || null
    case 'acquisition':
      return null
    case 'note':
    case 'problem':
    case 'repotted':
    case 'cutting':
    case 'pruned':
    case 'treated':
      return entry.body || null
    case 'measurement':
      return joinParts([
        entry.height_cm && `${entry.height_cm} cm`,
        entry.new_leaves && pluralize(entry.new_leaves, 'new leaf', 'new leaves'),
        entry.body,
      ])
    case 'rain':
      return joinParts([
        entry.plants.length > 1 && entry.plants.map((plant) => plant.nickname).join(', '),
        `${entry.rainfall_mm} mm`,
      ])
  }
}

function emojiFor(entry: JournalEntry): string {
  switch (entry.kind) {
    case 'water':
    case 'feed':
    case 'photo':
      return KIND_EMOJI[entry.kind]
    case 'achievement':
      return entry.emoji || '✨'
    case 'acquisition':
      return '✨'
    case 'note':
    case 'repotted':
    case 'cutting':
    case 'pruned':
    case 'treated':
      return '📝'
    case 'measurement':
      return '📏'
    case 'problem':
      return '🩺'
    case 'rain':
      return '🌧️'
  }
}

function formatTime(iso: string): string {
  if (!iso) return ''
  return new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}

function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })
}

function renderLeft(entry: JournalEntry) {
  if (entry.kind === 'photo' && entry.image_url) {
    return <img src={entry.image_url} alt="" className="w-10 h-10 rounded-md object-cover border border-paper-edge" />
  }

  if (entry.kind === 'acquisition' && entry.plant.species) {
    // journalPlantSchema's species projection never carries image_url —
    // no prop to pass, so this always falls back to the emoji tile,
    // matching the pre-TS runtime behaviour exactly.
    return <PlantAvatar size="md" shape="circle" />
  }

  return (
    <span
      aria-hidden="true"
      className={`w-10 h-10 rounded-full flex items-center justify-center text-base ${KIND_SCHEME[entry.kind]}`}
    >
      {emojiFor(entry)}
    </span>
  )
}

// Drawn for a rainy day only, so a journal without one (onboarding's sample)
// needs no UndoRainProvider.
function UndoRainButton({ entry }: { entry: RainJournalEntry }) {
  const { askToUndoRain } = useUndoRain()

  return (
    <Action
      variant="link"
      onClick={() => askToUndoRain(entry)}
      aria-label={`It didn't rain here, ${formatDay(entry.occurred_at)}`}
      className="ml-auto -my-0.5 shrink-0 rounded-sm px-1 py-1 text-xs font-extrabold"
    >
      It didn't rain here
    </Action>
  )
}

export type EntryProps = {
  entry: JournalEntry
}

function Entry({ entry }: EntryProps) {
  const primaryLine = primaryLineFor(entry)
  // A rainy day's line ends in its millimetres, which the undo is judged by, so
  // it's never cut short.
  const secondaryLine = secondaryFor(entry)

  return (
    <li className="flex flex-wrap items-start gap-x-3 gap-y-1 px-5 py-3 border-t border-paper-edge first:border-t-0 transition-colors hover:bg-paper-deep/50">
      <div className="shrink-0">{renderLeft(entry)}</div>
      <div className="flex-1 min-w-32">
        <p className="text-sm font-medium text-ink">{primaryLine}</p>
        {secondaryLine && (
          <p className={`mt-0.5 text-xs text-ink-soft ${entry.kind === 'rain' ? '' : 'line-clamp-2'}`}>
            {secondaryLine}
          </p>
        )}
      </div>
      <time dateTime={entry.occurred_at} className="shrink-0 text-xs text-ink-softer tabular-nums">
        {formatTime(entry.occurred_at)}
      </time>
      {entry.kind === 'rain' && <UndoRainButton entry={entry} />}
    </li>
  )
}

export default Entry
