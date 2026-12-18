# frozen_string_literal: true

require 'test_helper'

class NotificationsPurgeJobTest < ActiveJob::TestCase
  setup do
    @user = users(:john)
    @plant = plants(:wilty)
  end

  test 'deletes notifications read longer ago than the retention, with their events' do
    stale = deliver_water_due
    stale.update!(read_at: (NotificationsPurgeJob::READ_RETENTION + 1.day).ago)

    NotificationsPurgeJob.perform_now

    assert_not Noticed::Notification.exists?(stale.id)
    assert_not Noticed::Event.exists?(stale.event_id), 'a surviving care-due event would stop the sweeper re-sending'
  end

  test 'keeps notifications read inside the retention' do
    recent = deliver_water_due
    recent.update!(read_at: (NotificationsPurgeJob::READ_RETENTION - 1.day).ago)

    NotificationsPurgeJob.perform_now

    assert Noticed::Notification.exists?(recent.id)
  end

  test 'keeps unread notifications however old they are' do
    unread = deliver_water_due
    unread.update!(created_at: 1.year.ago)

    NotificationsPurgeJob.perform_now

    assert Noticed::Notification.exists?(unread.id)
  end

  private def deliver_water_due
    CareDue::WaterNotifier.with(
      record: @plant,
      plant_id: @plant.id,
      plant_nickname: @plant.nickname,
      days_overdue: 3
    ).deliver(@user)
    @user.notifications.last
  end
end
