import type { Plant } from '../../types/plant'
import { type CalloutLook, calloutOf, plantButtonName } from '../../utils/house/callout'
import Action from '../ui/Action'

type PlantLabelProps = {
  plant: Plant
  hasDot: boolean
  dotPulse: number
  onChoose: (plantId: number) => void
  onFocus: (plantId: number) => void
  onPoint: (plantId: number) => void
  onBlur: (event: React.FocusEvent) => void
  onElement: (plantId: number, element: HTMLElement | null) => void
  onButton: (plantId: number, element: HTMLElement | null) => void
}

// A coral fill would hide Action's emerald ring, so an overdue callout names
// its fill (darkFill) for a ring that reads on it (CLAUDE.md "Colour
// contrast"). The stem down to the plant takes the callout's text colour, as
// the prototype's does.
const CALLOUT_LOOK: Record<CalloutLook, { callout: string; stem: string; darkFill?: 'coral' }> = {
  overdue: { callout: 'bg-coral text-on-coral', stem: 'text-coral-deep', darkFill: 'coral' },
  due: { callout: 'bg-paper text-sunshine-deep', stem: 'text-sunshine-deep' },
}

// A plant on the house is one with care due: its callout is its button, with a
// pulsing ring under its pot. The stage places the wrapper above the leaves and
// sizes the rest:
//   --lift        how far down the leaves are, which the stem reaches
//   --to-base     how far down the pot's foot is, where the ring sits
//   --ring-width  the pot's width as drawn
//   --to-plant    how far the plant is from the callout, slid to stay in view
//   --paint-order its place among the callouts, the highest on screen first
// The gold dot sits at the pot's foot, on its right, for the medal picked on
// the Milestones card; it is keyed on dotPulse so each choice replays its pulse.
// Keyboard focus lifts it above a room's label that may cover it (only focus:
// a hover lift would pull a callout over the + a pointer is heading for).
// The button comes last in the wrapper: the stage measures the last child's width.
export default function PlantLabel({
  plant,
  hasDot,
  dotPulse,
  onChoose,
  onFocus,
  onPoint,
  onBlur,
  onElement,
  onButton,
}: PlantLabelProps) {
  const callout = calloutOf(plant)
  if (!callout) return null

  const look = CALLOUT_LOOK[callout.look]
  return (
    <div
      ref={(element) => {
        onElement(plant.id, element)
        return () => onElement(plant.id, null)
      }}
      className="house-label house-plant-label"
    >
      <span
        aria-hidden="true"
        className="care-ring absolute top-[var(--to-base)] left-[var(--to-plant,0px)] -translate-x-1/2 -translate-y-1/2"
      />
      {hasDot && (
        <span key={dotPulse} aria-hidden="true" className={`gold-dot ${dotPulse > 0 ? 'gold-dot-pulse' : ''}`} />
      )}
      <span
        aria-hidden="true"
        className={`absolute -top-3 left-[var(--to-plant,0px)] h-[calc(12px+var(--lift,0px))] w-[1.5px] bg-current opacity-50 ${look.stem}`}
      />
      <Action
        variant="unstyled"
        darkFill={look.darkFill}
        ref={(element) => {
          onButton(plant.id, element)
          return () => onButton(plant.id, null)
        }}
        aria-label={plantButtonName(plant)}
        onClick={() => onChoose(plant.id)}
        onFocus={() => onFocus(plant.id)}
        onPointerEnter={() => onPoint(plant.id)}
        onBlur={onBlur}
        className={`callout-bob flex w-max max-w-[220px] -translate-x-1/2 -translate-y-[calc(100%+12px)] rounded-full px-2.5 py-[5px] text-[11px] font-extrabold whitespace-nowrap shadow-warm-md ${look.callout}`}
      >
        <span className="min-w-0 truncate">{plant.nickname}</span>
        <span className="shrink-0">&nbsp;· {callout.words}</span>
      </Action>
    </div>
  )
}
