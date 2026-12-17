import Skeleton from '../ui/Skeleton'
import { SPECIES_GRID_LAYOUT } from './SpeciesGrid'

export type SpeciesGridSkeletonProps = {
  count?: number
}

export default function SpeciesGridSkeleton({ count = 4 }: SpeciesGridSkeletonProps) {
  const cards = Array.from({ length: count }, (_, index) => index)
  return (
    <div aria-hidden="true" className={SPECIES_GRID_LAYOUT}>
      {cards.map((card) => (
        <Skeleton.Card key={card} className="p-3.5 gap-2.5">
          <Skeleton className="w-full aspect-[1.2]" />
          <div className="flex flex-col gap-1.5">
            <Skeleton variant="line" className="h-4 w-3/4" />
            <Skeleton variant="line" className="h-2.5 w-1/2" />
          </div>
          <div className="flex gap-1 mt-1">
            <Skeleton variant="round" className="h-5 w-14" />
            <Skeleton variant="round" className="h-5 w-16" />
          </div>
        </Skeleton.Card>
      ))}
    </div>
  )
}
