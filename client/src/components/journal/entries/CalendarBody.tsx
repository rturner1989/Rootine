import type { useJournalCalendar } from '../../../hooks/useJournalCalendar'
import type { RainJournalEntry } from '../../../types/journal'
import { isoDateKey } from '../../../utils/date/key'
import { buildCalendarGrid, type CalendarCell, startOfWeek } from '../../../utils/journal/calendarGrid'
import Action from '../../ui/Action'
import ErrorState from '../../ui/errors/ErrorState'
import Skeleton from '../../ui/Skeleton'
import MonthGrid from '../calendar/MonthGrid'
import MonthGridSkeleton from '../calendar/MonthGridSkeleton'
import EntrySkeleton from '../EntrySkeleton'
import type { CalendarFilters } from '../filter/config'
import WeekAgenda from '../WeekAgenda'

export type CalendarBodyProps = {
  query: ReturnType<typeof useJournalCalendar>
  isWeek: boolean
  cursor: Date
  filters: CalendarFilters
  today: Date
  selectedKey: string | null
  onOpenDay: (cell: CalendarCell, element: HTMLButtonElement) => void
  periodLabel: string
  fill: boolean
  onUndoRain: (entry: RainJournalEntry) => void
}

// The Week / Month body of the entries surface — loading + error states,
// then the week agenda or the month grid built from the windowed calendar
// query. The List view is the Timeline; Entries picks between them. Local
// UI state (cursor, selection) lives on Entries and arrives as props.
export default function CalendarBody({
  query,
  isWeek,
  cursor,
  filters,
  today,
  selectedKey,
  onOpenDay,
  periodLabel,
  fill,
  onUndoRain,
}: CalendarBodyProps) {
  if (query.isLoading) {
    return (
      <Skeleton.Region label="Loading your calendar…">
        {isWeek ? <EntrySkeleton count={5} /> : <MonthGridSkeleton />}
      </Skeleton.Region>
    )
  }

  if (query.error) {
    return (
      <ErrorState
        scheme="500"
        headingLevel="h2"
        title={
          <>
            Couldn't load <em>your calendar</em>
          </>
        }
        description="The calendar didn't load. Try again, or head back to Home."
        actions={[
          <Action key="retry" type="button" variant="primary" onClick={() => query.refetch()}>
            Try again
          </Action>,
          <Action key="home" variant="secondary" to="/">
            Back to Home
          </Action>,
        ]}
      />
    )
  }

  const scheduled = query.data?.scheduled ?? []

  if (isWeek) {
    return (
      <WeekAgenda
        weekStart={startOfWeek(cursor)}
        scheduled={scheduled}
        filters={filters}
        today={today}
        fill={fill}
        onUndoRain={onUndoRain}
      />
    )
  }

  // Count of tasks overdue as of today (all land on today's date) — drives
  // the red badge that cuts through today's green identity in the month grid.
  const todayKey = isoDateKey(today)
  const overdueTodayCount = scheduled.filter((item) => item.state === 'overdue' && item.date === todayKey).length

  return (
    <MonthGrid
      weeks={buildCalendarGrid(cursor, { events: query.data?.events, scheduled }, { today })}
      selectedKey={selectedKey}
      overdueTodayCount={overdueTodayCount}
      onOpenDay={onOpenDay}
      label={periodLabel}
      isPlaceholderData={query.isPlaceholderData}
      fill={fill}
    />
  )
}
