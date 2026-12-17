import Skeleton from '../ui/Skeleton'

export type EntrySkeletonProps = {
  count?: number
}

export default function EntrySkeleton({ count = 1 }: EntrySkeletonProps) {
  const rows = Array.from({ length: count }, (_, index) => index)
  return rows.map((row) => (
    <div
      key={row}
      aria-hidden="true"
      className="flex items-start gap-3 px-4 lg:px-5 py-3 border-t border-paper-edge first:border-t-0"
    >
      <Skeleton variant="round" className="shrink-0 w-10 h-10" />
      <div className="flex-1 flex flex-col gap-1.5 pt-1">
        <Skeleton variant="line" className="w-1/2" />
        <Skeleton variant="line" className="h-2.5 w-1/3" />
      </div>
      <Skeleton variant="line" className="shrink-0 h-2.5 w-10 mt-1" />
    </div>
  ))
}
