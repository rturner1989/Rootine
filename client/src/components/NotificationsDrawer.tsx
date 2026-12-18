import { faArrowLeft } from '@fortawesome/free-solid-svg-icons'
import { AnimatePresence, motion, type Transition, useReducedMotion } from 'motion/react'
import { useEffect, useState } from 'react'
import { useMarkAllNotificationsRead, useNotifications } from '../hooks/useNotifications'
import { useNotificationsContext } from '../hooks/useNotificationsContext'
import type { AppNotification, NotificationsResponse } from '../types/notification'
import { NOTIFICATION_FAMILIES } from '../utils/notificationFamilies'
import NotificationItem from './notifications/NotificationItem'
import Action from './ui/Action'
import ActionIcon from './ui/ActionIcon'
import DialogCard from './ui/DialogCard'
import Drawer from './ui/Drawer'
import EmptyState from './ui/EmptyState'
import WidgetError from './ui/errors/WidgetError'
import Heading from './ui/Heading'
import Skeleton from './ui/Skeleton'

const MAIN_VIEW_CAP = 5

type NotificationGroupMeta = {
  key: string
  label: string
  icon: string
  iconClass: string
}

type NotificationGroupMatcher = NotificationGroupMeta & { kinds: Set<string> }

const GROUPS: NotificationGroupMatcher[] = Object.entries(NOTIFICATION_FAMILIES).map(([key, family]) => ({
  key,
  label: family.label,
  icon: family.icon,
  iconClass: family.tint,
  kinds: new Set(family.kinds),
}))

const FALLBACK_GROUP: NotificationGroupMeta = {
  key: 'system',
  label: 'System',
  icon: '✨',
  iconClass: 'bg-mint text-emerald',
}

type GroupCount = { total: number; unread: number }

function groupFor(kind: string): NotificationGroupMeta {
  return GROUPS.find((candidate) => candidate.kinds.has(kind)) ?? FALLBACK_GROUP
}

function groupNotifications(notifications: AppNotification[]) {
  const buckets = new Map<string, { group: NotificationGroupMeta; items: AppNotification[] }>()
  for (const notification of notifications) {
    const group = groupFor(notification.kind)
    const bucket = buckets.get(group.key) ?? { group, items: [] }
    bucket.items.push(notification)
    buckets.set(group.key, bucket)
  }
  return Array.from(buckets.values())
}

function countsByGroup(kindCounts: NotificationsResponse['kind_counts']) {
  const counts = new Map<string, GroupCount>()
  for (const [kind, count] of Object.entries(kindCounts)) {
    const key = groupFor(kind).key
    const running = counts.get(key) ?? { total: 0, unread: 0 }
    counts.set(key, { total: running.total + count.total, unread: running.unread + count.unread })
  }
  return counts
}

type NotificationGroupProps = {
  group: NotificationGroupMeta
  items: AppNotification[]
  count: GroupCount
  onViewAll: () => void
  onClose: () => void
  capped: boolean
}

function NotificationGroup({ group, items, count, onViewAll, onClose, capped }: NotificationGroupProps) {
  const groupUnread = count.unread
  const visibleItems = capped ? items.slice(0, MAIN_VIEW_CAP) : items
  const hasHiddenInCapped = count.total > MAIN_VIEW_CAP
  // The drawer loads only the newest page, so an expanded group can hold
  // fewer rows than its count.
  const olderNotLoaded = !capped && count.total > items.length
  // Cap total stagger time so a 25-item expand doesn't take 1.5s. With
  // many items the per-item gap shrinks; with few it stays generous.
  const hiddenItemCount = Math.max(items.length - MAIN_VIEW_CAP, 0)
  const itemStaggerGap = hiddenItemCount > 0 ? Math.min(0.06, 0.5 / hiddenItemCount) : 0.06

  const icon = (
    <span
      aria-hidden="true"
      className={`w-[22px] h-[22px] rounded-full flex items-center justify-center text-[12px] ${group.iconClass}`}
    >
      {group.icon}
    </span>
  )

  const badge = groupUnread > 0 && (
    <>
      <span className="sr-only">{groupUnread} unread</span>
      <span
        aria-hidden="true"
        className="px-1.5 py-px rounded-full bg-coral text-on-coral text-[9px] font-extrabold tracking-[0.06em]"
      >
        {groupUnread} NEW
      </span>
    </>
  )

  // initial={{ opacity: 0 }}: sibling groups leave on expand and return on
  // collapse; without an enter state the return pops in at full opacity while
  // the exit fades. The wrapping AnimatePresence's initial={false} keeps this
  // from firing when the drawer first opens.
  return (
    <DialogCard
      icon={icon}
      label={group.label}
      badge={badge}
      expanded={!capped}
      initial={{ opacity: 0 }}
      viewAll={hasHiddenInCapped ? { count: count.total, onClick: onViewAll } : null}
    >
      <ul className="flex flex-col gap-0.5">
        <AnimatePresence initial={false}>
          {visibleItems.map((notification, index) => {
            const isNewlyRevealed = index >= MAIN_VIEW_CAP
            // layout="position" counter-scales against the card's layout
            // animation; without it the grow transform squashes every row
            // for the length of the expand.
            return (
              <motion.li
                key={notification.id}
                layout="position"
                initial={isNewlyRevealed ? { opacity: 0, y: 8 } : false}
                animate={{
                  opacity: 1,
                  y: 0,
                  transition: {
                    duration: 0.18,
                    ease: 'easeOut',
                    delay: 0.4 + (index - MAIN_VIEW_CAP) * itemStaggerGap,
                  },
                }}
                exit={{
                  opacity: 0,
                  transition: { duration: 0.12, ease: 'easeOut' },
                }}
              >
                <NotificationItem notification={notification} onClose={onClose} />
              </motion.li>
            )
          })}
        </AnimatePresence>
      </ul>
      {olderNotLoaded && (
        <p className="px-2 pt-2 text-[11px] text-ink-softer">
          Showing the latest {items.length} of {count.total}.
        </p>
      )}
    </DialogCard>
  )
}

export default function NotificationsDrawer() {
  const { open, closeDrawer } = useNotificationsContext()
  const { data, isLoading, isError, refetch } = useNotifications()
  const markAllRead = useMarkAllNotificationsRead()
  const [viewKey, setViewKey] = useState<string | null>(null)
  // Header swap lags the body — title + back-arrow change once items
  // have settled, so the eye finishes on the body content rather than
  // the chrome. Reverts immediately on collapse so back-press feels
  // responsive.
  const [headerKey, setHeaderKey] = useState<string | null>(null)
  const shouldReduceMotion = useReducedMotion()
  const transition: Transition = shouldReduceMotion ? { duration: 0 } : { duration: 0.2, ease: 'easeOut' }

  useEffect(() => {
    if (!viewKey) {
      setHeaderKey(null)
      return
    }
    const handle = setTimeout(() => setHeaderKey(viewKey), 800)
    return () => clearTimeout(handle)
  }, [viewKey])

  useEffect(() => {
    if (!open) setViewKey(null)
  }, [open])

  const notifications = data?.notifications ?? []
  const unreadCount = data?.unread_count ?? 0
  const grouped = groupNotifications(notifications)
  const groupCounts = countsByGroup(data?.kind_counts ?? {})
  const expandedGroup = viewKey ? grouped.find((entry) => entry.group.key === viewKey) : null
  const headerGroup = headerKey ? grouped.find((entry) => entry.group.key === headerKey) : null

  function renderBody() {
    if (isLoading) {
      return (
        <Skeleton.Region label="Loading notifications…">
          <Skeleton.Rows count={4} />
        </Skeleton.Region>
      )
    }
    if (isError) return <WidgetError label="Couldn't load your notifications." onRetry={() => refetch()} />
    if (notifications.length === 0) {
      return (
        <EmptyState
          variant="inline"
          tone="forest"
          icon={<span aria-hidden="true">🌿</span>}
          title={
            <>
              You're all <em className="italic">caught up</em>
            </>
          }
          description="New notifications land here when plants need you or milestones arrive."
          headingLevel="h3"
          className="py-10"
        />
      )
    }
    return (
      <AnimatePresence mode="popLayout" initial={false}>
        {(expandedGroup ? [expandedGroup] : grouped).map(({ group, items }) => (
          <NotificationGroup
            key={group.key}
            group={group}
            items={items}
            count={groupCounts.get(group.key) ?? { total: items.length, unread: 0 }}
            capped={!expandedGroup}
            onViewAll={() => setViewKey(group.key)}
            onClose={closeDrawer}
          />
        ))}
      </AnimatePresence>
    )
  }

  return (
    <Drawer open={open} onClose={closeDrawer} title="Notifications">
      <header className="flex items-center justify-between gap-2 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-2.5 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <AnimatePresence initial={false}>
            {headerGroup && (
              <motion.div
                key="back"
                initial={{ opacity: 0, width: 0 }}
                animate={{ opacity: 1, width: 'auto' }}
                exit={{ opacity: 0, width: 0 }}
                transition={transition}
                className="overflow-hidden"
              >
                <ActionIcon
                  icon={faArrowLeft}
                  label="Back to all notifications"
                  onClick={() => setViewKey(null)}
                  scheme="ink"
                  className="shrink-0"
                />
              </motion.div>
            )}
          </AnimatePresence>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={headerGroup ? headerGroup.group.key : 'index'}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={transition}
            >
              <Heading as="h2" variant="panel">
                {headerGroup ? headerGroup.group.label : 'Notifications'}
              </Heading>
            </motion.div>
          </AnimatePresence>
        </div>
      </header>

      <p aria-live="polite" className="sr-only">
        {data && `${unreadCount} unread ${unreadCount === 1 ? 'notification' : 'notifications'}`}
      </p>

      <div className="flex items-center justify-between min-h-4 px-4 pb-2.5 text-[11px] font-semibold text-ink-softer shrink-0">
        {data && (
          <span>
            {unreadCount} unread · {data.week_count} this week
          </span>
        )}
        {unreadCount > 0 && (
          <Action
            variant="unstyled"
            onClick={() => markAllRead.mutate()}
            disabled={markAllRead.isPending}
            className="text-emerald font-bold underline decoration-dotted"
          >
            Mark all as read
          </Action>
        )}
      </div>

      <div
        className={`flex-1 min-h-0 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex flex-col gap-3 ${
          expandedGroup ? 'overflow-hidden' : 'overflow-y-auto'
        }`}
      >
        {renderBody()}
      </div>
    </Drawer>
  )
}
