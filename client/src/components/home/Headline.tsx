import { faPlus } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useAddSpace } from '../../hooks/useAddSpace'
import { useAuth } from '../../hooks/useAuth'
import { useProfile } from '../../hooks/useProfile'
import { useLocalClock } from '../../hooks/useToday'
import { parseLocalDate } from '../../utils/dateInput'
import { headlineWords } from '../../utils/headline'
import { PAGE_HEADING_ID } from '../../utils/homeHeadings'
import type { HomeRoom } from '../../utils/homeRooms'
import Action from '../ui/Action'
import PageHeader from '../ui/PageHeader'

function greetingAt(hour: number): string {
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

export type HeadlineProps = { rooms: HomeRoom[] }

export default function Headline({ rooms }: HeadlineProps) {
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
      meta={<span className="text-sm [overflow-wrap:anywhere]">{detail}</span>}
      actions={
        <Action variant="flat" onClick={openAddSpace}>
          <FontAwesomeIcon icon={faPlus} className="w-3 h-3 text-emerald" aria-hidden="true" />
          Add a space
        </Action>
      }
    >
      <span className="inline-block max-w-full truncate align-bottom pb-1.5 -mb-1.5 pr-1">{lead}</span>{' '}
      <em className={hasLate ? 'text-coral-deep' : 'text-emerald'}>{emphasis}</em> today.
    </PageHeader>
  )
}
