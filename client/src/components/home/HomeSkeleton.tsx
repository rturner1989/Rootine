import Skeleton from '../ui/Skeleton'

const ROOMS = [1, 2]
const TILES = [1, 2, 3]

export default function HomeSkeleton() {
  return (
    <Skeleton.Region label="Loading your plants…" className="flex flex-col gap-6">
      <div className="flex items-end justify-between gap-4">
        <div className="flex flex-col gap-2.5">
          <Skeleton variant="line" className="h-2.5 w-[220px]" />
          <Skeleton variant="line" className="h-[58px] w-[520px]" />
          <Skeleton variant="line" className="h-3.5 w-[300px]" />
        </div>
        <Skeleton variant="line" className="h-9 w-[134px]" />
      </div>
      <div className="flex items-start gap-7">
        <div className="flex flex-1 flex-col gap-7 min-w-0">
          {ROOMS.map((room) => (
            <div key={room} className="flex flex-col gap-3">
              <div className="flex flex-col gap-2">
                <Skeleton variant="line" className="h-2.5 w-[200px]" />
                <Skeleton variant="line" className="h-11 w-[220px]" />
                <Skeleton variant="line" className="h-4 w-[260px]" />
              </div>
              <div className="plant-tile-grid">
                {TILES.map((tile) => (
                  <Skeleton key={tile} className="h-[134px]" />
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="flex flex-col gap-3 w-[330px] shrink-0">
          <Skeleton className="h-[220px]" />
          <Skeleton className="h-[170px]" />
        </div>
      </div>
    </Skeleton.Region>
  )
}
