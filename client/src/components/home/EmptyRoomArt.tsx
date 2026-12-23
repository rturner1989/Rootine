const RAILING_POSTS =
  'M15 103V77M195 103V77M30 95.5V69.5M180 95.5V69.5M45 88V62M165 88V62M60 80.5V54.5M150 80.5V54.5M75 73V47M135 73V47M90 65.5V39.5M120 65.5V39.5M105 58V32'
const DECK_PLANKS = 'M30 95.5L120 140.5M45 88L135 133M60 80.5L150 125.5M75 73L165 118M90 65.5L180 110.5'

function Floor() {
  return (
    <>
      <path d="M15 103L105 148L195 103V110L105 155L15 110Z" className="fill-ink-soft/35" />
      <path d="M105 58L195 103L105 148L15 103Z" className="fill-paper-deep" />
    </>
  )
}

function SunlitSpot() {
  return (
    <>
      <path d="M116 75.5L156 95.5L116 115.5L76 95.5Z" className="fill-sunshine/30" />
      <path
        d="M116 82L143 95.5L116 109L89 95.5Z"
        strokeWidth="1.6"
        strokeDasharray="5 4"
        className="fill-paper/70 stroke-control-edge"
      />
    </>
  )
}

function Walls() {
  return (
    <>
      <path d="M15 103V48L105 3V58Z" className="fill-mint" />
      <path d="M195 103V48L105 3V58Z" className="fill-paper" />
      <path
        d="M15 103V48L105 3L195 48V103M105 3V58M15 103L105 58L195 103"
        strokeWidth="1.5"
        className="fill-none stroke-paper-edge"
      />
      <path d="M128 29L168 49V77L128 57Z" strokeWidth="3" className="fill-sky stroke-paper-edge" />
      <path d="M148 39V67M128 43L168 63" strokeWidth="2.5" className="stroke-paper" />
    </>
  )
}

function Sky() {
  return (
    <>
      <circle cx="52" cy="34" r="13" className="fill-sunshine" />
      <path d="M134 34a9 9 0 0 1 17-4a8 8 0 0 1 13 6a6 6 0 0 1-2 12h-27a7 7 0 0 1-1-14Z" className="fill-sky" />
    </>
  )
}

function Deck() {
  return (
    <>
      <path d={DECK_PLANKS} strokeWidth="1.2" className="stroke-paper-edge" />
      <path d={RAILING_POSTS} strokeWidth="1.5" className="stroke-control-edge/60" />
      <path d="M15 77L105 32L195 77" strokeWidth="3" className="fill-none stroke-control-edge" />
    </>
  )
}

export type EmptyRoomArtProps = { isOutdoor: boolean }

// Flat SVG, not the 3D house: Home's Simple view is what people see when 3D
// can't be drawn.
export default function EmptyRoomArt({ isOutdoor }: EmptyRoomArtProps) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 210 160"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="block w-[210px] h-40"
    >
      {isOutdoor && <Sky />}
      <Floor />
      {isOutdoor ? <Deck /> : <Walls />}
      <SunlitSpot />
    </svg>
  )
}
