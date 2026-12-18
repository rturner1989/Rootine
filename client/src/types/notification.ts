import { z } from 'zod'

// ApplicationNotifier#as_json (Noticed::Notification, notification_methods
// block) — kind is derived from the notifier class name at runtime
// ('care_due_water', 'care_due_feed', 'achievement', ...), not a fixed
// Rails enum, so it stays a free string rather than z.enum.
export const appNotificationSchema = z.object({
  id: z.number(),
  kind: z.string(),
  title: z.string(),
  meta: z.string().nullable(),
  url: z.string().nullable(),
  // jsonb, shape varies per notifier subclass (plant_id/days_overdue for
  // CareDue::*, achievement_id/title/label/emoji/url for Achievement).
  // Column has no NOT NULL / default (noticed_events.params) — every
  // current notifier uses required_param so it's always populated in
  // practice, but the contract doesn't guarantee it.
  params: z.record(z.string(), z.unknown()).nullable(),
  read_at: z.string().nullable(),
  created_at: z.string(),
})

export type AppNotification = z.infer<typeof appNotificationSchema>

const kindCountSchema = z.object({
  total: z.number(),
  unread: z.number(),
})

// NotificationsController#index — the drawer feed + bell badge count. The
// feed is only the newest page; the counts cover every visible notification.
// kind_counts is keyed by `kind` and omits kinds with nothing visible.
export const notificationsResponseSchema = z.object({
  unread_count: z.number(),
  week_count: z.number(),
  kind_counts: z.record(z.string(), kindCountSchema),
  notifications: z.array(appNotificationSchema),
})

export type NotificationsResponse = z.infer<typeof notificationsResponseSchema>

// NotificationsController#update — mark-one-read response.
export const notificationUpdateResponseSchema = z.object({
  unread_count: z.number(),
  notification: appNotificationSchema,
})

export type NotificationUpdateResponse = z.infer<typeof notificationUpdateResponseSchema>

// Notifications::ReadAllController#update — mark-all-read response.
export const notificationsReadAllResponseSchema = z.object({
  unread_count: z.number(),
})

export type NotificationsReadAllResponse = z.infer<typeof notificationsReadAllResponseSchema>
