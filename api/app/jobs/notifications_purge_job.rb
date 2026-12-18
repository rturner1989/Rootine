# frozen_string_literal: true

# The drawer stops showing a read notification after User::NOTIFICATION_WINDOW;
# this is what actually deletes it, once it is long past mattering. Unread
# rows are never purged, for the same reason they never roll off.
#
# Deletes the event, not just the notification: a surviving care-due event
# tells the sweeper the plant already has its row, so it would refresh a
# notification that no longer exists instead of sending a new one.
class NotificationsPurgeJob < ApplicationJob
  READ_RETENTION = 90.days

  queue_as :default

  def perform
    purgeable = Noticed::Notification.where(read_at: ...READ_RETENTION.ago)
    Noticed::Event.where(id: purgeable.select(:event_id)).destroy_all
  end
end
