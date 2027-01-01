import type { Ref } from 'react'
import type { StandInReason } from '../../utils/home/view'
import Action from '../ui/Action'

type Words = { lead: string; rest?: string }

const WORDS: Record<StandInReason, Words> = {
  'no-3d': {
    lead: "The house can't be drawn here.",
    rest: "This browser isn't giving us 3D graphics, so this is the simple view for now.",
  },
  'not-loaded': { lead: 'The house would not load.', rest: 'This is the simple view for now.' },
  lost: { lead: 'The house stopped drawing.', rest: 'This is the simple view for now.' },
  asked: { lead: 'This is the simple view for now.' },
}

// ref: where focus goes when the drawing is lost during a visit.
export type StandInNoticeProps = {
  reason: StandInReason
  isTrying: boolean
  onTry: () => void
  onBack: () => void
  ref: Ref<HTMLDivElement>
}

// Why the Simple view is here in the house's place, for someone whose saved view
// is still the house, and the way back.
export default function StandInNotice({ reason, isTrying, onTry, onBack, ref }: StandInNoticeProps) {
  const { lead, rest } = WORDS[reason]

  function renderWayBack() {
    if (reason === 'asked')
      return (
        <Action onClick={onBack} className="shrink-0">
          Back to the house
        </Action>
      )

    return (
      <Action busy={isTrying} onClick={onTry} className="shrink-0">
        Try the house again
      </Action>
    )
  }

  return (
    <div
      ref={ref}
      role="status"
      tabIndex={-1}
      className="mb-7 flex items-center gap-3.5 rounded-md bg-paper px-4 py-3 shadow-warm-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald"
    >
      <p className="flex-1 min-w-0 text-[13px] leading-normal text-ink-soft">
        <strong className="text-ink">{lead}</strong> {rest} Your home view is still set to House.
      </p>
      {renderWayBack()}
    </div>
  )
}
