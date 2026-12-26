import type { RefObject } from 'react'
import type { RainJournalEntry, ScheduledCareItem } from '../../../types/journal'
import type { CalendarCell } from '../../../utils/journal/calendarGrid'
import Popover, { type PopoverPlacement } from '../../ui/Popover'
import DayDetail from '../calendar/DayDetail'
import type { CalendarFilters } from '../filter/config'

const LONG_DATE: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' }

export type DaySelection = { cell: CalendarCell; placement: PopoverPlacement }

export type DayDetailCloseInfo = { reason?: 'outside' | 'escape' }

export type DayDetailSurfaceProps = {
  selected: DaySelection | null
  onClose: (info?: DayDetailCloseInfo) => void
  anchorRef: RefObject<HTMLElement | null>
  filters: CalendarFilters
  scheduled: ScheduledCareItem[]
  onUndoRain: (entry: RainJournalEntry) => void
}

export default function DayDetailSurface({
  selected,
  onClose,
  anchorRef,
  filters,
  scheduled,
  onUndoRain,
}: DayDetailSurfaceProps) {
  const date = selected?.cell.date
  const dateLabel = date ? date.toLocaleDateString(undefined, LONG_DATE) : undefined
  const open = selected != null

  return (
    <Popover
      key={selected?.cell.key ?? null}
      open={open}
      onClose={onClose}
      anchorRef={anchorRef}
      portal
      placement={selected?.placement ?? 'bottom-left'}
      surface="panel"
      modal
      role="dialog"
      label={dateLabel}
    >
      {selected && date && <DayDetail date={date} filters={filters} scheduled={scheduled} onUndoRain={onUndoRain} />}
    </Popover>
  )
}
