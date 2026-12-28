import type { SpeciesCommunityStats } from '../../types/species'
import SectionCard from '../ui/SectionCard'
import StatGrid from '../ui/StatGrid'

export type CommunityStatsProps = {
  community?: SpeciesCommunityStats | null
}

const TITLE = 'How people grow this'

// Anonymous, server-computed facts about how people here actually grow this
// species. Everything is read straight from the `community` payload — the
// client never recomputes an interval or a percentage. Absent below the
// server's grower-privacy floor.
export default function CommunityStats({ community }: CommunityStatsProps) {
  if (!community) {
    return (
      <SectionCard title={TITLE}>
        <p className="text-sm text-ink-soft italic">
          Not enough growers yet — community stats appear once a few more people are growing this.
        </p>
      </SectionCard>
    )
  }

  const medianDays = community.median_watering_days
  const wateringInterval = medianDays === null ? '—' : `every ${medianDays} days`
  const keptOnSchedule = community.kept_on_schedule_pct === null ? '—' : `${community.kept_on_schedule_pct}%`
  const stats = [
    { label: 'Growers here', value: community.grower_count },
    { label: 'Typically watered', value: wateringInterval },
    { label: 'Usual light', value: community.typical_light ?? '—' },
    { label: 'Kept on schedule', value: keptOnSchedule },
  ]

  return (
    <SectionCard title={TITLE}>
      <StatGrid stats={stats} columns={4} />
    </SectionCard>
  )
}
