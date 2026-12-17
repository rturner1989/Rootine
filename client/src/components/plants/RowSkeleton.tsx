import Skeleton from '../ui/Skeleton'

export type RowSkeletonProps = {
  count?: number
}

export default function RowSkeleton({ count = 1 }: RowSkeletonProps) {
  const rows = Array.from({ length: count }, (_, index) => index)
  return rows.map((row) => (
    <div
      key={row}
      aria-hidden="true"
      className="grid grid-cols-[40px_1fr_140px_24px] sm:grid-cols-[40px_1fr_160px_24px] items-center gap-3.5 px-4 sm:px-[18px] py-2.5 border-t border-paper-edge first:border-t-0"
    >
      <Skeleton variant="round" className="w-10 h-10" />
      <div className="flex flex-col gap-1.5 min-w-0">
        <Skeleton variant="line" className="w-1/2" />
        <Skeleton variant="line" className="h-2.5 w-1/3" />
      </div>
      <Skeleton variant="line" className="h-2.5 w-20" />
      <Skeleton variant="round" className="justify-self-end w-5 h-5" />
    </div>
  ))
}
