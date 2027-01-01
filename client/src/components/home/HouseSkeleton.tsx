import Skeleton from '../ui/Skeleton'

const MEDALS = [1, 2, 3, 4]
const TILES = [1, 2, 3, 4]

// One row of Next few days: its day, then its chips.
function Row({ day, chips }: { day: string; chips: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Skeleton variant="line" className={`h-2.5 ${day}`} />
      <Skeleton variant="line" className={`h-[22px] ${chips}`} />
    </div>
  )
}

// The headline's lines, or only their space: the house after signing in stands
// alone, but the cards must not jump down when the headline arrives.
function Headline({ isBlank }: { isBlank: boolean }) {
  return (
    <div className={`skeleton-reveal flex flex-col ${isBlank ? 'invisible' : ''}`}>
      <Skeleton variant="line" className="h-2.5 w-[220px] my-[3px] mb-[11px]" />
      <Skeleton variant="line" className="h-[46px] w-[520px] max-w-full my-1" />
      <Skeleton variant="line" className="h-3.5 w-[300px] mt-[9px]" />
    </div>
  )
}

function Cards() {
  return (
    <div className="skeleton-reveal flex flex-col gap-3">
      <Skeleton.Card className="gap-3.5 p-4">
        <Skeleton variant="line" className="h-[18px] w-32" />
        <Row day="w-14" chips="w-[220px]" />
        <Row day="w-[72px]" chips="w-40" />
        <Row day="w-16" chips="w-[190px]" />
      </Skeleton.Card>
      <Skeleton.Card className="gap-3 p-4">
        <Skeleton variant="line" className="h-[18px] w-[104px]" />
        <div className="flex gap-2.5">
          {MEDALS.map((medal) => (
            <Skeleton key={medal} variant="round" className="w-9 h-9" />
          ))}
        </div>
      </Skeleton.Card>
    </div>
  )
}

// Four rooms round a middle, back one first, so a nearer one covers it. Each is
// a floor and its two back walls:
//
//        1
//      2   3
//        4
const ROOM_SPOTS = [
  { x: 150, y: 0 },
  { x: 0, y: 75 },
  { x: 300, y: 75 },
  { x: 150, y: 150 },
]
const ROOM_DELAY_MS = 90

function Rooms() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 -96 600 396"
      className="skeleton-reveal w-full h-full max-w-[760px] max-h-[520px]"
    >
      {ROOM_SPOTS.map(({ x, y }, index) => (
        <g key={`${x}-${y}`} transform={`translate(${x} ${y})`}>
          <g className="bare-room" style={{ animationDelay: `${index * ROOM_DELAY_MS}ms` }}>
            <polygon points="0,75 150,0 150,-90 0,-15" className="fill-paper-deep" />
            <polygon points="150,0 300,75 300,-15 150,-90" className="fill-paper-edge" />
            <polygon points="150,0 300,75 150,150 0,75" className="fill-paper-edge/70" />
          </g>
        </g>
      ))}
    </svg>
  )
}

// An open room's details, for a load at its address.
function RoomDetails() {
  return (
    <div className="skeleton-reveal flex flex-col gap-2.5">
      <Skeleton variant="line" className="h-2.5 w-[180px]" />
      <Skeleton variant="line" className="h-[46px] w-[260px]" />
      <Skeleton variant="line" className="h-5 w-[360px] max-w-full" />
      <div className="plant-tile-grid mt-6">
        {TILES.map((tile) => (
          <Skeleton key={tile} variant="block" className="h-[236px]" />
        ))}
      </div>
    </div>
  )
}

function Rail() {
  return (
    <div className="skeleton-reveal flex flex-col gap-1.5 p-0.5">
      <Skeleton variant="block" className="h-[72px]" />
      <span className="mx-2.5 my-0.5 h-px bg-paper-edge" />
      <div className="flex flex-col gap-1.5 p-0.5">
        {TILES.map((tile) => (
          <Skeleton key={tile} variant="block" className="h-[72px]" />
        ))}
      </div>
    </div>
  )
}

// Home's house view while it loads, piece by piece: Home puts each where the
// loaded one goes, with one status beside them (house doc §6.12).
export default { Headline, Cards, Rooms, RoomDetails, Rail }
