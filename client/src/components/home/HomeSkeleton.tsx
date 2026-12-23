import Skeleton from '../ui/Skeleton'

const ROOMS = [1, 2]
const TILES = [1, 2, 3]

export default function HomeSkeleton() {
  return (
    <Skeleton.Region label="Loading your plants…" className="flex flex-col gap-6">
      <div className="flex flex-col gap-2.5">
        <Skeleton variant="line" className="h-2.5 w-[220px]" />
        <Skeleton variant="line" className="h-[46px] w-[520px]" />
        <Skeleton variant="line" className="h-3.5 w-[300px]" />
      </div>
      {ROOMS.map((room) => (
        <div key={room} className="flex flex-col gap-3">
          <div className="flex flex-col gap-2">
            <Skeleton variant="line" className="h-2.5 w-[200px]" />
            <Skeleton variant="line" className="h-[34px] w-[220px]" />
            <Skeleton variant="line" className="h-4 w-[260px]" />
          </div>
          <div className="plant-tile-grid">
            {TILES.map((tile) => (
              <Skeleton key={tile} className="h-[148px]" />
            ))}
          </div>
        </div>
      ))}
    </Skeleton.Region>
  )
}
