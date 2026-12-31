import { faPlus } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { Ref } from 'react'
import { useAddSpace } from '../../hooks/useAddSpace'
import { useAuth } from '../../hooks/useAuth'
import { useProfile } from '../../hooks/useProfile'
import { useLocalClock } from '../../hooks/useToday'
import { parseLocalDate } from '../../utils/date/input'
import { PAGE_HEADING_ID } from '../../utils/home/headings'
import { headlineWords } from '../../utils/home/headline'
import type { HomeRoom } from '../../utils/home/rooms'
import Action from '../ui/Action'
import PageHeader from '../ui/PageHeader'

function greetingAt(hour: number): string {
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

// hasAddSpace: the house view leaves it out, its empty plot takes that job.
// headingRef: Home's hold on the page heading, to put focus on it.
export type HeadlineProps = { rooms: HomeRoom[]; hasAddSpace?: boolean; headingRef: Ref<HTMLHeadingElement> }

export default function Headline({ rooms, hasAddSpace = true, headingRef }: HeadlineProps) {
  const { user } = useAuth()
  const { open: openAddSpace } = useAddSpace()
  // useAuth only watches the cached profile. This keeps it fetched, so the
  // streak follows a watering and a new day.
  const { data: profile } = useProfile()
  const { today, hour } = useLocalClock()

  const { lead, emphasis, hasLate, detail } = headlineWords(rooms, profile?.stats.care_streak_days ?? 0)
  const firstName = user?.name.split(' ')[0] ?? 'there'
  const date = parseLocalDate(today).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'long' })

  return (
    <PageHeader
      eyebrow={`${greetingAt(hour)}, ${firstName} · ${date}`}
      headingVariant="display-lg"
      headingId={PAGE_HEADING_ID}
      headingRef={headingRef}
      meta={<span className="text-sm">{detail}</span>}
      actions={
        hasAddSpace && (
          <Action onClick={openAddSpace} className="home-add-space">
            <FontAwesomeIcon icon={faPlus} className="w-3 h-3 text-emerald" aria-hidden="true" />
            Add a space
          </Action>
        )
      }
    >
      <span className="inline-block max-w-full truncate align-bottom pb-1.5 -mb-1.5 pr-1">{lead}</span>{' '}
      <em className={hasLate ? 'text-coral-deep' : 'text-emerald'}>{emphasis}</em> today.
    </PageHeader>
  )
}
