import { useEffect, useRef } from 'react'
import { useJournalWindow } from '../../../hooks/useJournalWindow'
import type { RainJournalEntry, ScheduledCareItem } from '../../../types/journal'
import Skeleton from '../../ui/Skeleton'
import Entry from '../Entry'
import EntrySkeleton from '../EntrySkeleton'
import type { CalendarFilters } from '../filter/config'
import ScheduledRow from './ScheduledRow'

// The day-detail body. Past/today entries are fetched on demand (the month
// query only carries compact dots); future + overdue care is passed in from
// the calendar's already-loaded schedule, so it shows "Water due: Monty" on
// days nothing was logged. Logged bounds are the exact local-day instants so
// they match the local day the dots were bucketed into, regardless of the
// server's timezone. Reuses the Timeline Entry row for logged events.
const LONG_DATE: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' }

export type DayDetailProps = {
  date: Date
  filters: CalendarFilters
  scheduled?: ScheduledCareItem[]
  onUndoRain: (entry: RainJournalEntry) => void
}

export default function DayDetail({ date, filters, scheduled = [], onUndoRain }: DayDetailProps) {
  const dateLabel = date.toLocaleDateString(undefined, LONG_DATE)
  // Focus starts on the details themselves, so keyboard + SR users land inside
  // the dialog and hear the date first. Popover's autoFocus would skip to the
  // first control, which can be a rainy day's undo.
  const rootRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    rootRef.current?.focus()
  }, [])

  const dayEnd = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999)
  const { entries, isLoading, error } = useJournalWindow({
    plantIds: filters.plantIds,
    kinds: filters.kinds,
    dateFrom: date.toISOString(),
    dateTo: dayEnd.toISOString(),
  })

  function renderBody() {
    if (isLoading) {
      return (
        <Skeleton.Region label="Loading this day…">
          <EntrySkeleton count={3} />
        </Skeleton.Region>
      )
    }

    if (error) {
      return <p className="px-5 py-6 text-center text-xs text-ink-soft">Couldn't load this day.</p>
    }

    if (entries.length === 0 && scheduled.length === 0) {
      return <p className="px-5 py-6 text-center text-xs italic text-ink-softer">Nothing logged on this day.</p>
    }

    return (
      <ul className="flex flex-col">
        {scheduled.map((item) => (
          <ScheduledRow key={`${item.kind}-${item.plant_id}-${item.state}`} item={item} />
        ))}
        {entries.map((entry) => (
          <Entry key={entry.id} entry={entry} onUndoRain={onUndoRain} />
        ))}
      </ul>
    )
  }

  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      className="flex max-h-[60vh] w-[clamp(15rem,80vw,20rem)] flex-col focus:outline-none"
    >
      <header className="shrink-0 border-b border-paper-edge px-5 py-2.5">
        <p className="eyebrow-label text-ink-softer">{dateLabel}</p>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">{renderBody()}</div>
    </div>
  )
}
