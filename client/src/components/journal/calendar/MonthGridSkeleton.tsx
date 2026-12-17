import Skeleton from '../../ui/Skeleton'

const DAYS_SHOWN = 35

export default function MonthGridSkeleton() {
  const days = Array.from({ length: DAYS_SHOWN }, (_, index) => index)
  return (
    <div aria-hidden="true" className="flex flex-col px-3 py-3">
      <div className="grid grid-cols-7 gap-1.5 px-1.5 pb-2">
        {days.slice(0, 7).map((day) => (
          <Skeleton key={day} variant="line" className="h-2 w-6 mx-auto" />
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1.5 px-1.5">
        {days.map((day) => (
          <Skeleton key={day} className="min-h-[3.25rem] sm:min-h-[4.25rem]" />
        ))}
      </div>
    </div>
  )
}
