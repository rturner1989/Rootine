import { useDashboard } from '../../hooks/useDashboard'
import ProgressRing from '../ui/ProgressRing'
import Skeleton from '../ui/Skeleton'

const MILESTONES = [7, 30, 100, 365]

function nextMilestone(current: number): number {
  return MILESTONES.find((target) => current < target) ?? MILESTONES[MILESTONES.length - 1]
}

export type StreakStatProps = {
  className?: string
}

// Direct port of the v2 mockup `.progress-ring.streak` (docs/mockups/plantcare-ui/v2/17-today-density-v1.html).
// Coral ring fills toward the next milestone (7 → 30 → 100 → 365).
// Reuses the ProgressRing primitive established in onboarding so the
// shape stays consistent across surfaces.
export default function StreakStat({ className = '' }: StreakStatProps) {
  const { data, isLoading, isError, refetch } = useDashboard()

  // Mounted inline in the page header and inside a DialogCard in the
  // Organiser drawer — both budget for exactly a 72px ring, not a
  // WidgetError block. Keep the ring's footprint and swap its centre
  // content for a retry affordance instead, echoing WidgetError's
  // warning glyph + coral-deep tone rather than inventing new colours.
  if (isError) {
    return (
      <div role="alert">
        <ProgressRing
          value={0}
          size={72}
          strokeWidth={5}
          color="var(--paper-edge)"
          trackColor="var(--paper-deep)"
          className={className}
        >
          <button
            type="button"
            onClick={() => refetch()}
            className="flex flex-col items-center justify-center leading-none"
          >
            <span aria-hidden="true" className="text-lg text-coral-deep">
              ⚠
            </span>
            <span className="sr-only">Couldn't load your streak. Retry.</span>
            <span
              aria-hidden="true"
              className="mt-1 text-[9px] font-extrabold tracking-[0.12em] uppercase text-ink-softer"
            >
              Retry
            </span>
          </button>
        </ProgressRing>
      </div>
    )
  }

  // Without this the ring reads "0 day streak" until the dashboard lands,
  // which looks like a lost streak rather than one on its way.
  if (isLoading) {
    return (
      <Skeleton.Region label="Loading your streak…">
        <ProgressRing value={0} size={72} strokeWidth={5} trackColor="var(--paper-deep)" className={className}>
          <span className="flex flex-col items-center gap-1.5">
            <Skeleton variant="line" className="h-5 w-5" />
            <Skeleton variant="line" className="h-2 w-10" />
          </span>
        </ProgressRing>
      </Skeleton.Region>
    )
  }

  const current = data?.streak?.current ?? 0
  const target = nextMilestone(current)
  const percent = Math.min(100, Math.round((current / target) * 100))

  return (
    <ProgressRing
      value={percent}
      size={72}
      strokeWidth={5}
      color="var(--coral)"
      trackColor="var(--paper-deep)"
      className={className}
    >
      <span className="flex flex-col items-center justify-center leading-none">
        <span className="font-display italic font-medium text-[22px] text-coral-deep">{current}</span>
        <span className="mt-1 max-w-[52px] text-center text-[9px] leading-[1.15] font-extrabold tracking-[0.12em] uppercase text-ink-softer">
          Visit streak
        </span>
      </span>
    </ProgressRing>
  )
}
