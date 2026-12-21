import { useNavigate } from 'react-router-dom'
import { useMarkNotificationRead } from '../../hooks/useNotifications'
import type { AppNotification } from '../../types/notification'
import Action from '../ui/Action'

function timeAgo(isoString: string): string {
  const seconds = Math.floor((Date.now() - new Date(isoString).getTime()) / 1000)
  if (seconds < 60) return 'just now'

  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m`

  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h`

  const days = Math.floor(hours / 24)
  if (days < 7) return `${days}d`

  return new Date(isoString).toLocaleDateString()
}

// params is Record<string, unknown>: every notifier's shape isn't modelled
// (types/notification.ts), so string fields are narrowed where they're read.
function stringParam(notification: AppNotification, key: string): string | null {
  const value = notification.params?.[key]
  return typeof value === 'string' && value !== '' ? value : null
}

// Mirrors the journal's achievement entry: the achievement's own emoji on a
// sunshine disc, where a care row shows a plant.
function rowAppearance(notification: AppNotification) {
  if (notification.kind === 'achievement') {
    return {
      avatar: stringParam(notification, 'emoji') ?? '🏆',
      avatarClass: 'bg-sunshine',
      eyebrow: notification.title,
      eyebrowClass: 'text-sunshine-deep',
      detail: null,
      body: stringParam(notification, 'label') ?? notification.meta,
    }
  }
  if (notification.kind === 'rain_day') {
    return {
      avatar: '🌧️',
      avatarClass: 'bg-sky',
      eyebrow: 'Rain',
      eyebrowClass: 'text-sky-deep',
      detail: notification.meta,
      body: notification.title,
    }
  }
  return {
    avatar: '🌱',
    avatarClass: 'bg-[image:var(--gradient-paper)]',
    eyebrow: stringParam(notification, 'plant_nickname') ?? 'Plant',
    eyebrowClass: 'text-emerald',
    detail: notification.meta,
    body: notification.title,
  }
}

export type NotificationItemProps = {
  notification: AppNotification
  onClose?: () => void
}

export default function NotificationItem({ notification, onClose }: NotificationItemProps) {
  const navigate = useNavigate()
  const markRead = useMarkNotificationRead()
  const unread = !notification.read_at
  const appearance = rowAppearance(notification)

  // Closing follows navigation, not the click: a notification with nowhere to
  // go would otherwise shut the drawer mid-triage.
  function handleClick() {
    if (unread) markRead.mutate(notification.id)
    if (!notification.url) return

    navigate(notification.url)
    onClose?.()
  }

  return (
    <Action
      variant="unstyled"
      onClick={handleClick}
      className="group relative w-full flex items-start gap-2.5 px-2 py-2 text-left rounded-md cursor-pointer hover:bg-paper-deep/60 transition-colors"
    >
      {unread && <span className="sr-only">Unread.</span>}
      <span
        aria-hidden="true"
        className={`w-7 h-7 rounded-full flex items-center justify-center text-[13px] shrink-0 ring-2 ${appearance.avatarClass} ${
          unread ? 'ring-coral-edge' : 'ring-paper-edge'
        }`}
      >
        {appearance.avatar}
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-[10px] font-extrabold uppercase tracking-[0.12em] text-ink-softer mb-0.5">
          <span className={appearance.eyebrowClass}>{appearance.eyebrow}</span>
          {appearance.detail && <span> · {appearance.detail}</span>}
        </span>
        <span className="block text-xs text-ink leading-snug">{appearance.body}</span>
      </span>
      <span className="font-display italic text-[10px] text-ink-softer shrink-0 pt-0.5">
        {timeAgo(notification.created_at)}
      </span>
    </Action>
  )
}
