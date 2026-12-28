import { faBell } from '@fortawesome/free-solid-svg-icons'
import { useNotifications } from '../../hooks/useNotifications'
import { useNotificationsContext } from '../../hooks/useNotificationsContext'
import ActionIcon from '../ui/ActionIcon'
import type { TooltipPlacement } from '../ui/Tooltip'

export type NotificationsTriggerProps = {
  tooltipPlacement?: TooltipPlacement
}

// Bell icon in app chrome — no room for a WidgetError panel, and the
// drawer it opens already carries the full error treatment. On a failed
// request this stays a plain bell (no unread badge, since the count is
// unknown) but swaps its accessible name/tooltip so assistive tech and
// hover users aren't told "no notifications" when the truth is "we
// don't know".
function notificationsLabel(isError: boolean, unread: number): string {
  if (isError) return 'Notifications unavailable'
  if (unread > 0) return `Notifications (${unread} unread)`
  return 'Notifications'
}

export default function NotificationsTrigger({ tooltipPlacement = 'bottom' }: NotificationsTriggerProps) {
  const { openDrawer } = useNotificationsContext()
  const { data, isError } = useNotifications()
  const unread = data?.unread_count ?? 0

  const badge = !isError && unread > 0 && (
    <span
      aria-hidden="true"
      className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-coral text-on-coral text-[9px] font-extrabold flex items-center justify-center leading-none ring-2 ring-paper"
    >
      {unread > 9 ? '9+' : unread}
    </span>
  )

  return (
    <ActionIcon
      icon={faBell}
      label={notificationsLabel(isError, unread)}
      onClick={openDrawer}
      scheme="paper"
      size="md"
      tooltip={isError ? 'Notifications unavailable' : 'Notifications'}
      tooltipPlacement={tooltipPlacement}
      badge={badge}
      className="shrink-0"
    />
  )
}
