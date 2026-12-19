import { useToday } from '../../../hooks/useToday'
import { useWeather } from '../../../hooks/useWeather'
import type { DashboardResponse } from '../../../types/dashboard'
import { DOT_EDGE, DOT_FILL } from '../../../utils/careDots'
import Action from '../../ui/Action'
import Skeleton from '../../ui/Skeleton'
import WeatherIcon from '../WeatherIcon'

const DAY_FORMATTER = new Intl.DateTimeFormat(undefined, { weekday: 'short' })
const DATE_FORMATTER = new Intl.DateTimeFormat(undefined, { day: 'numeric' })

// Parse YYYY-MM-DD as local-midnight, not UTC.
function parseLocalDate(isoDate: string): Date {
  const [year, month, day] = isoDate.split('-').map(Number)
  return new Date(year, month - 1, day)
}

const STRIP_CLASSES = 'grid grid-cols-7 gap-1.5'
const CHIP_FRAME_CLASSES = 'flex flex-col items-center gap-1.5 py-3 px-1 rounded-md border-[1.5px]'
const DAY_SLOTS = [1, 2, 3, 4, 5, 6, 7]

function WeekStripSkeleton() {
  return (
    <Skeleton.Region label="Loading this week…" className={STRIP_CLASSES}>
      {DAY_SLOTS.map((slot) => (
        <div key={slot} aria-hidden="true" className={`${CHIP_FRAME_CLASSES} bg-paper-deep border-paper-edge`}>
          <Skeleton variant="line" className="h-[15px] w-8" />
          <Skeleton variant="line" className="h-6 w-6" />
          <Skeleton variant="round" className="w-7 h-7" />
          <span className="min-h-[10px]" />
        </div>
      ))}
    </Skeleton.Region>
  )
}

export type WeekStripProps = {
  tasksByDay?: DashboardResponse['tasks_by_day']
  selectedDate?: string
  onSelectDate?: (date: string) => void
}

// 7-day chip strip — selected day drives the rituals list below.
// Counts come from `tasksByDay` (dashboard payload). Today defaults
// to selected on first render. The independent "today" dot persists
// even when another day is selected so the user always knows which
// day is real.
export default function WeekStrip({ tasksByDay = {}, selectedDate, onSelectDate }: WeekStripProps) {
  const { week, isLoading } = useWeather()
  const today = useToday()

  if (isLoading) return <WeekStripSkeleton />

  return (
    <div className={STRIP_CLASSES}>
      {week.map((day) => {
        const date = parseLocalDate(day.date)
        const isSelected = selectedDate === day.date
        const isToday = day.date === today
        const counts = tasksByDay[day.date] ?? { water: 0, feed: 0 }

        const accessibleParts = [
          DAY_FORMATTER.format(date),
          DATE_FORMATTER.format(date),
          isToday ? 'today' : null,
          counts.water > 0 ? `${counts.water} watering ${counts.water === 1 ? 'task' : 'tasks'}` : null,
          counts.feed > 0 ? `${counts.feed} feeding ${counts.feed === 1 ? 'task' : 'tasks'}` : null,
        ].filter(Boolean)

        return (
          <Action
            key={day.date}
            variant="unstyled"
            onClick={() => onSelectDate?.(day.date)}
            aria-pressed={isSelected}
            aria-label={accessibleParts.join(' · ')}
            className={`${CHIP_FRAME_CLASSES} transition-all duration-quick ${
              isSelected
                ? 'bg-mint border-leaf text-ink shadow-warm-md scale-[1.04]'
                : 'bg-paper-deep border-paper-edge text-ink hover:bg-mint/40 hover:border-leaf hover:scale-[1.02]'
            }${isToday ? ' ring-1 ring-emerald/40' : ''}`}
          >
            <span
              className={`text-[10px] font-bold uppercase tracking-[0.08em] ${
                isToday || isSelected ? 'text-emerald' : 'text-ink-softer'
              }`}
            >
              {isToday ? 'Today' : DAY_FORMATTER.format(date)}
            </span>
            <span className="font-display italic font-medium text-2xl leading-none text-ink">
              {DATE_FORMATTER.format(date)}
            </span>

            <WeatherIcon scheme={day.scheme} iconName={day.icon_name} size={28} />

            <span className="flex items-center gap-1 min-h-[10px]" aria-hidden="true">
              {counts.water > 0 ? (
                <span className="inline-flex items-center gap-0.5 text-[10px] font-bold">
                  <span className={`w-2 h-2 rounded-full border ${DOT_FILL.water} ${DOT_EDGE.water}`} />
                  {counts.water}
                </span>
              ) : null}
              {counts.feed > 0 ? (
                <span className="inline-flex items-center gap-0.5 text-[10px] font-bold">
                  <span className={`w-2 h-2 rounded-full border ${DOT_FILL.feed} ${DOT_EDGE.feed}`} />
                  {counts.feed}
                </span>
              ) : null}
            </span>
          </Action>
        )
      })}
    </div>
  )
}
