import Skeleton from '../../ui/Skeleton'

export type RoomCardSkeletonProps = {
  count?: number
}

export default function RoomCardSkeleton({ count = 1 }: RoomCardSkeletonProps) {
  const cards = Array.from({ length: count }, (_, index) => index)
  return cards.map((card) => (
    <Skeleton.Card key={card} className="h-full min-h-[200px] p-4 gap-2.5">
      <div className="flex items-start gap-2.5">
        <Skeleton variant="round" className="shrink-0 w-[34px] h-[34px]" />
        <div className="flex-1 flex flex-col gap-1.5 pt-1">
          <Skeleton variant="line" className="w-2/3" />
          <Skeleton variant="line" className="h-2 w-1/3" />
        </div>
      </div>
      <div className="flex gap-1">
        <Skeleton variant="round" className="w-8 h-8" />
        <Skeleton variant="round" className="w-8 h-8" />
        <Skeleton variant="round" className="w-8 h-8" />
      </div>
      <div className="mt-auto pt-2.5 border-t border-dashed border-paper-edge flex flex-col gap-2 min-h-[62px]">
        <Skeleton variant="line" className="w-3/4" />
        <Skeleton variant="line" className="w-1/2" />
      </div>
    </Skeleton.Card>
  ))
}
