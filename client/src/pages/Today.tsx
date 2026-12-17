import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { queryKeys } from '../api/queryKeys'
import Highlights from '../components/today/Highlights'
import PlantsRow from '../components/today/PlantsRow'
import StartJungleDialog from '../components/today/StartJungleDialog'
import TodayHeader from '../components/today/TodayHeader'
import WeatherWidget from '../components/today/WeatherWidget'
import WeekCard from '../components/today/week/WeekCard'
import Action from '../components/ui/Action'
import EmptyState from '../components/ui/EmptyState'
import ErrorState from '../components/ui/errors/ErrorState'
import Skeleton from '../components/ui/Skeleton'
import { useAddPlant } from '../hooks/useAddPlant'
import { useAuth } from '../hooks/useAuth'
import { useDashboard } from '../hooks/useDashboard'
import { usePlants } from '../hooks/usePlants'
import { useToday } from '../hooks/useToday'

const HIGHLIGHT_PLACEHOLDERS = [1, 2, 3]
const TASK_PLACEHOLDERS = [1, 2, 3]
const PLANT_PLACEHOLDERS = [1, 2, 3, 4]

function renderLoadingBody() {
  return (
    <Skeleton.Region label="Loading your plants…" className="flex flex-col gap-4 lg:gap-5 min-w-0">
      <Skeleton className="h-[88px]" />
      <Skeleton.Card className="p-4 gap-3">
        <Skeleton variant="line" className="h-4 w-28" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {HIGHLIGHT_PLACEHOLDERS.map((placeholder) => (
            <Skeleton key={placeholder} className="h-[60px]" />
          ))}
        </div>
      </Skeleton.Card>
      <Skeleton.Card className="p-4 gap-3">
        <Skeleton variant="line" className="h-4 w-32" />
        <Skeleton className="h-14" />
        {TASK_PLACEHOLDERS.map((placeholder) => (
          <div key={placeholder} className="flex items-center gap-3">
            <Skeleton variant="round" className="shrink-0 w-10 h-10" />
            <Skeleton.Text lines={2} className="flex-1" />
          </div>
        ))}
      </Skeleton.Card>
      <Skeleton.Card className="p-4 gap-3 overflow-hidden">
        <Skeleton variant="line" className="h-4 w-36" />
        <div className="flex gap-3">
          {PLANT_PLACEHOLDERS.map((placeholder) => (
            <Skeleton key={placeholder} className="shrink-0 w-40 h-[166px]" />
          ))}
        </div>
      </Skeleton.Card>
    </Skeleton.Region>
  )
}

export default function Today() {
  const { user } = useAuth()
  const { open: openAddPlant } = useAddPlant()
  const queryClient = useQueryClient()
  const today = useToday()
  const [selectedDate, setSelectedDate] = useState(today)
  const [shownToday, setShownToday] = useState(today)
  const [jungleWizardOpen, setJungleWizardOpen] = useState(false)

  // Past midnight the old day has left the strip, so a selection on it
  // moves to the new today rather than leaving the page read-only.
  if (shownToday !== today) {
    setShownToday(today)
    if (selectedDate < today) setSelectedDate(today)
  }
  const isToday = selectedDate === today

  // The undated dashboard query is "today" for every consumer; once the day
  // turns over its cached tasks and week dots belong to yesterday.
  const dayLoaded = useRef(today)
  useEffect(() => {
    if (dayLoaded.current === today) return

    dayLoaded.current = today
    queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all })
  }, [today, queryClient])

  // Pass undefined for today so we share the cache key with other consumers
  // of useDashboard. Only future-day previews carry the date param.
  const { data, isLoading, error, refetch } = useDashboard(isToday ? undefined : selectedDate)
  const { data: plants = [] } = usePlants()

  const tasks = data?.tasks ?? []
  const tasksByDay = data?.tasks_by_day ?? {}
  const totalPlants = data?.stats?.total_plants ?? 0
  const totalSpaces = data?.stats?.total_spaces ?? 0
  const firstName = user?.name?.split(' ')[0]
  const noPlants = totalPlants === 0
  const noSpaces = totalSpaces === 0

  if (isLoading) {
    return (
      <div className="flex flex-col flex-1 gap-4 lg:gap-6 px-3 lg:px-6 py-4 lg:py-6 overflow-x-hidden">
        <TodayHeader firstName={firstName} />
        {renderLoadingBody()}
      </div>
    )
  }

  if (error) {
    return (
      <ErrorState
        scheme="500"
        title={
          <>
            Something <em>wobbled</em> on our end
          </>
        }
        description="We couldn't fetch your plants. Try again, or head back home."
        actions={[
          <Action key="retry" type="button" variant="primary" onClick={() => refetch()}>
            Try again
          </Action>,
        ]}
      />
    )
  }

  function renderBody() {
    if (noSpaces) {
      return (
        <EmptyState
          tone="sunshine"
          icon={<span>🏠</span>}
          title={
            <>
              Start your <em>jungle</em>
            </>
          }
          description="A space, a plant, and you're off. We'll walk you through it."
          actions={
            <Action onClick={() => setJungleWizardOpen(true)} variant="primary">
              Get started
            </Action>
          }
        />
      )
    }

    if (noPlants) {
      return (
        <EmptyState
          tone="mint"
          icon={<span>🌱</span>}
          title={
            <>
              Your jungle <em>starts here</em>
            </>
          }
          description="Add a plant to see it come alive."
          actions={
            <Action onClick={() => openAddPlant()} variant="primary">
              Add a plant
            </Action>
          }
        />
      )
    }

    return (
      <div className="flex flex-col gap-4 lg:gap-5 min-w-0">
        <WeatherWidget variant="strip" />
        <Highlights data={data} />
        <WeekCard
          tasks={tasks}
          plants={plants}
          tasksByDay={tasksByDay}
          selectedDate={selectedDate}
          onSelectDate={setSelectedDate}
          isLoading={isLoading}
          isToday={isToday}
        />
        <PlantsRow plants={plants} spacesCount={totalSpaces} />
      </div>
    )
  }

  return (
    <div className="flex flex-col flex-1 gap-4 lg:gap-6 px-3 lg:px-6 py-4 lg:py-6 overflow-x-hidden">
      <TodayHeader firstName={firstName} />
      {renderBody()}
      <StartJungleDialog open={jungleWizardOpen} onClose={() => setJungleWizardOpen(false)} />
    </div>
  )
}
