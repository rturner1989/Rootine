import { useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useJournal } from '../../hooks/useJournal'
import { useJournalCalendar, usePrefetchAdjacentMonths } from '../../hooks/useJournalCalendar'
import { useLocalStorageState } from '../../hooks/useLocalStorageState'
import { useToday } from '../../hooks/useToday'
import type { RainJournalEntry } from '../../types/journal'
import type { CalendarCell } from '../../utils/calendarGrid'
import { addDays, addMonths, gridRange, startOfWeek, weekRange } from '../../utils/calendarGrid'
import { parseLocalDate } from '../../utils/dateInput'
import { isoDateKey } from '../../utils/dateKey'
import { pluralize } from '../../utils/pluralize'
import CalendarBody from './entries/CalendarBody'
import DayDetailSurface, { type DayDetailCloseInfo, type DaySelection } from './entries/DayDetailSurface'
import Toolbar from './entries/Toolbar'
import { type CalendarFilters, dateRangeSummaryLabel, readJournalFilters } from './filter/config'
import StatsRail from './StatsRail'
import Timeline from './Timeline'
import UndoRainDayDialog from './UndoRainDayDialog'

// "8 – 14 Sep 2025", widening to "29 Sep – 5 Oct 2025" when the week spans
// two months.
function weekLabel(cursor: Date): string {
  const start = startOfWeek(cursor)
  const end = addDays(start, 6)
  const startFormat =
    start.getMonth() === end.getMonth()
      ? { day: 'numeric' as const }
      : { day: 'numeric' as const, month: 'short' as const }
  return `${start.toLocaleDateString(undefined, startFormat)} – ${end.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}`
}

export type EntriesProps = {
  plantId?: number | null
  fill?: boolean
}

// The Journal entries surface — one diary seen three ways off a List / Week
// / Month toggle. List is the infinite logged feed (Timeline); Week + Month
// are the calendar views (CalendarBody) overlaying scheduled care. This component owns the
// orchestration — active view + visible period + selected day (local UI
// state), the windowed events + schedule (server state), the stats-rail open
// state — and delegates rendering: the toolbar, the per-view body, the shared
// rail, and the day-detail surface. Each query is gated to its view so the
// inactive one doesn't fetch. Scoped to one plant on Plant Detail (plantId),
// or the URL plant/kind filters on the all-plants journal.
export default function Entries({ plantId = null, fill = false }: EntriesProps) {
  const [searchParams] = useSearchParams()
  const urlFilters = readJournalFilters(searchParams)
  // List carries the full filter set (incl. date range); the calendar views
  // drop date — the visible window IS their date range.
  const listFilters = plantId ? { ...urlFilters, plantIds: [plantId] } : urlFilters
  const calendarFilters: CalendarFilters = {
    plantIds: listFilters.plantIds,
    kinds: listFilters.kinds,
  }

  const [view, setView] = useState('month')
  const [cursor, setCursor] = useState(() => new Date())
  const [selected, setSelected] = useState<DaySelection | null>(null)
  const [rainDayToUndo, setRainDayToUndo] = useState<number | null>(null)
  const anchorRef = useRef<HTMLElement | null>(null)
  const [railOpen, setRailOpen] = useLocalStorageState('journal:stats-rail:v1', true)
  const isList = view === 'list'
  const isWeek = view === 'week'
  const range = isWeek ? weekRange(cursor) : gridRange(cursor)

  // List reads its summary off the same query Timeline runs (shared cache
  // key — one fetch); the calendar endpoint now ships a window-scoped
  // summary so the rail's "in view" counts work in Week / Month too.
  const journalQuery = useJournal(listFilters, { enabled: isList })
  const calendarQuery = useJournalCalendar(range, calendarFilters, { enabled: !isList })
  usePrefetchAdjacentMonths(cursor, calendarFilters, {
    enabled: view === 'month' && calendarQuery.isSuccess && !calendarQuery.isPlaceholderData,
  })
  const summary = isList ? journalQuery.data?.pages[0]?.summary : calendarQuery.data?.summary

  // Stats rail is the all-plants journal's concern — a single
  // scoped plant doesn't warrant "most active plants".
  const showRail = !plantId
  const hasActiveFilter =
    listFilters.kinds.length > 0 ||
    listFilters.dateFrom != null ||
    listFilters.dateTo != null ||
    (!plantId && listFilters.plantIds.length > 0)

  const today = parseLocalDate(useToday())
  const periodLabel = isWeek
    ? weekLabel(cursor)
    : cursor.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
  const isCurrentPeriod = isWeek
    ? isoDateKey(startOfWeek(cursor)) === isoDateKey(startOfWeek(today))
    : cursor.getFullYear() === today.getFullYear() && cursor.getMonth() === today.getMonth()

  const selectedKey = selected?.cell.key ?? null
  const scheduledForSelected = selected
    ? (calendarQuery.data?.scheduled ?? []).filter((item) => item.date === selectedKey)
    : []

  // Anchor placement flips toward the viewport centre so a bottom-row /
  // right-column cell doesn't push the popover off-screen.
  function openDay(cell: CalendarCell, element: HTMLButtonElement) {
    const rect = element.getBoundingClientRect()
    const vertical = rect.bottom > window.innerHeight / 2 ? 'top' : 'bottom'
    const horizontal = rect.right > window.innerWidth / 2 ? 'right' : 'left'
    anchorRef.current = element
    // vertical/horizontal are each a two-member literal union, so the
    // template always produces one of PopoverPlacement's four members —
    // TS just doesn't fold the interpolation into that literal type itself.
    setSelected({ cell, placement: `${vertical}-${horizontal}` as DaySelection['placement'] })
  }

  function closeDay({ reason }: DayDetailCloseInfo = {}) {
    const trigger = anchorRef.current
    setSelected(null)
    if (reason === 'escape') trigger?.focus()
  }

  // The confirm lives out here because the row that asks for it may sit in the
  // day popover, which closes first: two modals would fight over Tab.
  function askToUndoRain(entry: RainJournalEntry) {
    setSelected(null)
    setRainDayToUndo(entry.rain_day_id)
  }

  function closeUndoRain(closedRainDayId: number | null) {
    setRainDayToUndo((openRainDayId) => (openRainDayId === closedRainDayId ? null : openRainDayId))
  }

  // Paging unmounts the anchored day button, so drop any open popover first.
  // Step moves by week or month depending on the active view.
  function changePeriod(delta: number) {
    setSelected(null)
    setCursor((current) => (isWeek ? addDays(current, delta * 7) : addMonths(current, delta)))
  }

  function jumpToToday() {
    setSelected(null)
    setCursor(today)
  }

  function changeView(next: string) {
    setSelected(null)
    setView(next)
  }

  function renderBody() {
    if (isList) {
      return (
        <Timeline
          filters={listFilters}
          hasActiveFilter={hasActiveFilter}
          today={today}
          fill={fill}
          onUndoRain={askToUndoRain}
        />
      )
    }

    return (
      <CalendarBody
        query={calendarQuery}
        isWeek={isWeek}
        cursor={cursor}
        filters={calendarFilters}
        today={today}
        selectedKey={selectedKey}
        onOpenDay={openDay}
        periodLabel={periodLabel}
        fill={fill}
        onUndoRain={askToUndoRain}
      />
    )
  }

  const summaryLine =
    isList && summary && summary.entry_count > 0 ? (
      <p className="text-xs font-semibold text-ink-soft">
        {pluralize(summary.entry_count, 'entry', 'entries')}
        {!plantId && ` across ${pluralize(summary.plant_count, 'plant')}`}
        {` · ${dateRangeSummaryLabel(listFilters.dateFrom, listFilters.dateTo)}`}
      </p>
    ) : null

  return (
    <div className={`flex flex-col ${fill ? 'flex-1 min-h-0' : ''}`}>
      <Toolbar
        view={view}
        onViewChange={changeView}
        plantId={plantId}
        periodLabel={periodLabel}
        isWeek={isWeek}
        isCurrentPeriod={isCurrentPeriod}
        onPrev={() => changePeriod(-1)}
        onNext={() => changePeriod(1)}
        onToday={jumpToToday}
        showRail={showRail}
        railOpen={railOpen}
        onRailToggle={() => setRailOpen((value) => !value)}
        statsCount={summary?.entry_count ?? 0}
        summaryLine={summaryLine}
      />
      <div
        className={`grid min-h-0 ${fill ? 'flex-1' : ''} transition-[grid-template-columns] duration-large motion-reduce:transition-none ${
          showRail && railOpen ? 'grid-cols-[1fr_260px]' : 'grid-cols-[1fr_0px]'
        }`}
      >
        <div className={`min-h-0 ${fill ? 'flex flex-col overflow-hidden' : ''}`}>{renderBody()}</div>
        {showRail && <StatsRail summary={summary} />}
      </div>

      <DayDetailSurface
        selected={selected}
        onClose={closeDay}
        anchorRef={anchorRef}
        filters={calendarFilters}
        scheduled={scheduledForSelected}
        onUndoRain={askToUndoRain}
      />

      <UndoRainDayDialog rainDayId={rainDayToUndo} onClose={closeUndoRain} />
    </div>
  )
}
