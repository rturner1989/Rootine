# frozen_string_literal: true

require 'test_helper'

# rubocop:disable-next Rails/SkipsModelValidations -- update_columns pins an anchor relative to a travelled-to clock without the fixtures' other anchors tripping the bounds
class NotificationsSweeperJobTest < ActiveJob::TestCase
  test 'fires CareDue::WaterNotifier for plants with water overdue' do
    plant = plants(:wilty)
    plant.update!(last_watered_at: 60.days.ago, calculated_watering_days: 7)
    user = plant.space.user

    NotificationsSweeperJob.perform_now

    water_due = user.notifications.find_by(type: 'CareDue::WaterNotifier::Notification')
    assert_not_nil water_due
    assert_equal 'care_due_water', water_due.kind
  end

  test 'fires CareDue::FeedNotifier separately when feeding is overdue' do
    plant = plants(:wilty)
    plant.update!(last_fed_at: 200.days.ago, calculated_feeding_days: 30)
    user = plant.space.user

    NotificationsSweeperJob.perform_now

    feed_due = user.notifications.find_by(type: 'CareDue::FeedNotifier::Notification')
    assert_not_nil feed_due
    assert_equal 'care_due_feed', feed_due.kind
  end

  test 'a plant that stays due keeps one row, however many sweeps run' do
    plant = plants(:wilty)
    plant.update!(last_watered_at: 60.days.ago, calculated_watering_days: 7)
    user = plant.space.user

    NotificationsSweeperJob.perform_now
    initial = user.notifications.count

    3.times { NotificationsSweeperJob.perform_now }

    assert_equal initial, user.notifications.count
  end

  test 'a later sweep refreshes the day count rather than adding a row' do
    plant = plants(:wilty)
    plant.update!(last_watered_at: 60.days.ago, calculated_watering_days: 7)
    user = plant.space.user
    NotificationsSweeperJob.perform_now
    water_due = user.notifications.find_by!(type: 'CareDue::WaterNotifier::Notification')
    first_meta = water_due.meta

    travel 5.days do
      NotificationsSweeperJob.perform_now
    end

    assert_equal 1, water_due_rows(user, plant).count
    assert_not_equal first_meta, water_due.reload.meta
  end

  # The row is a live task again today, so it goes back to unread — otherwise
  # a plant read once would stay quiet however long it goes without water.
  test 'refreshing an already-read row makes it unread again' do
    plant = plants(:wilty)
    plant.update!(last_watered_at: 60.days.ago, calculated_watering_days: 7)
    user = plant.space.user
    NotificationsSweeperJob.perform_now
    water_due = user.notifications.find_by!(type: 'CareDue::WaterNotifier::Notification')
    water_due.mark_as_read!

    NotificationsSweeperJob.perform_now

    assert_nil water_due.reload.read_at
  end

  # Resolution destroys the event, so nothing survives for a later sweep to
  # refresh — a plant that goes due again starts a genuinely new row.
  test 'a plant that was watered and falls due again gets a fresh row' do
    plant = plants(:wilty)
    plant.update!(last_watered_at: 60.days.ago, calculated_watering_days: 7)
    user = plant.space.user
    NotificationsSweeperJob.perform_now
    cleared = user.notifications.find_by!(type: 'CareDue::WaterNotifier::Notification')

    plant.care_logs.create!(care_type: CareLog::WATERING)
    assert_not Noticed::Notification.exists?(cleared.id)

    plant.update!(last_watered_at: 60.days.ago)
    NotificationsSweeperJob.perform_now

    assert_equal 1, water_due_rows(user, plant).count
  end

  test 'fires no care-due notification when the user has opted out of care reminders' do
    plant = plants(:wilty)
    plant.update!(last_watered_at: 60.days.ago, calculated_watering_days: 7,
                  last_fed_at: 200.days.ago, calculated_feeding_days: 30)
    user = plant.space.user
    user.update!(notify_care_reminders: false)

    NotificationsSweeperJob.perform_now

    assert_nil user.notifications.find_by(type: 'CareDue::WaterNotifier::Notification')
    assert_nil user.notifications.find_by(type: 'CareDue::FeedNotifier::Notification')
  end

  test 'opting out of care reminders still lets achievements through' do
    plant = plants(:wilty)
    user = plant.space.user
    user.update!(notify_care_reminders: false)

    travel_to plant.created_at + 30.days do
      assert_difference -> { milestones_for(user, plant).count }, 1 do
        NotificationsSweeperJob.perform_now
      end
    end
  end

  test 'skips dormant users with no plants' do
    dormant_users = User.where.missing(:plants)
    assert dormant_users.exists?, 'expected at least one user with no plants in fixtures'
    initial = Noticed::Notification.where(recipient: dormant_users).count

    NotificationsSweeperJob.perform_now

    assert_equal initial, Noticed::Notification.where(recipient: dormant_users).count
  end

  test 'fires AchievementNotifier when a plant hits a 30-day anniversary today' do
    plant = plants(:wilty)
    user = plant.space.user

    travel_to plant.created_at + 30.days do
      assert_difference -> { milestones_for(user, plant).count }, 1 do
        NotificationsSweeperJob.perform_now
      end
    end
  end

  test 'milestone is idempotent — re-running the same day does not duplicate' do
    plant = plants(:wilty)
    user = plant.space.user

    travel_to plant.created_at + 30.days do
      NotificationsSweeperJob.perform_now
      initial = milestones_for(user, plant).count

      NotificationsSweeperJob.perform_now
      assert_equal initial, milestones_for(user, plant).count
    end
  end

  test 'does not fire any milestone for a plant whose age does not match a milestone day' do
    plant = plants(:wilty)
    user = plant.space.user

    travel_to plant.created_at + 17.days do
      NotificationsSweeperJob.perform_now
    end

    assert_equal 0, milestones_for(user, plant).count
  end

  test 'each later anniversary unlocks after the first' do
    plant = plants(:wilty)
    user = plant.space.user
    created_on = Date.new(2025, 3, 1)
    plant.update_columns(created_at: created_on.in_time_zone.change(hour: 9))

    [created_on + 30.days, created_on + 100.days, created_on + 1.year, created_on + 2.years].each do |anniversary_on|
      travel_to anniversary_on.in_time_zone.change(hour: 7) do
        NotificationsSweeperJob.perform_now
      end
    end

    earned = user.achievements.where(kind: 'plant_anniversary', source: plant).order(:milestone)
    assert_equal [30, 100, 365, 730], earned.pluck(:milestone)
    assert_equal ['30 days with Wilty', '100 days with Wilty', '1 year with Wilty', '2 years with Wilty'], earned.map(&:label)
    assert_equal 4, milestones_for(user, plant).count
  end

  test 'a missed sweep catches the anniversary up the next time it runs' do
    plant = plants(:wilty)
    user = plant.space.user

    travel_to plant.created_at + 32.days do
      assert_difference -> { milestones_for(user, plant).count }, 1 do
        NotificationsSweeperJob.perform_now
      end
    end

    assert_equal [30], user.achievements.where(kind: 'plant_anniversary', source: plant).pluck(:milestone)
  end

  test 'catch-up awards only the latest missed milestone' do
    plant = plants(:wilty)
    user = plant.space.user

    travel_to plant.created_at + 120.days do
      NotificationsSweeperJob.perform_now
    end

    assert_equal [100], user.achievements.where(kind: 'plant_anniversary', source: plant).pluck(:milestone)
  end

  test 'anniversaries count from acquired_at' do
    travel_to Time.zone.local(2026, 6, 10, 7) do
      plant = plants(:wilty)
      plant.update!(acquired_at: Date.new(2025, 6, 8))

      NotificationsSweeperJob.perform_now

      earned = plant.space.user.achievements.find_by!(kind: 'plant_anniversary', source: plant)
      assert_equal 365, earned.milestone
      assert_equal '1 year with Wilty', earned.label
    end
  end

  test "anniversaries land on the user's calendar day" do
    plant = plants(:wilty)
    user = plant.space.user
    user.update!(timezone: 'Pacific/Auckland')
    plant.update_columns(created_at: Time.utc(2026, 5, 11, 9))

    travel_to Time.utc(2026, 6, 9, 13, 0) do
      NotificationsSweeperJob.perform_now
    end

    assert_equal [30], user.achievements.where(kind: 'plant_anniversary', source: plant).pluck(:milestone)
  end

  test 'a plant left to the rain gets its feed reminder and no water reminder until the hold ends' do
    travel_to Time.utc(2026, 12, 10, 7)
    olive = plants(:olive)
    olive.update_columns(last_watered_at: 7.days.ago, last_fed_at: 31.days.ago, calculated_feeding_days: 30)
    olive.space.update_columns(rain_expected_on: Date.current)

    NotificationsSweeperJob.perform_now
    assert_equal ['CareDue::FeedNotifier'], olive.noticed_events.where('type LIKE ?', 'CareDue::%').pluck(:type)

    travel 1.day
    NotificationsSweeperJob.perform_now
    assert_equal 1, water_due_rows(users(:rosa), olive).count
  end

  test 'judging the hold adds no query per plant' do
    travel_to Time.utc(2026, 12, 10, 7)
    rosa = users(:rosa)
    rosa.update!(notify_achievements: false)
    held = [plants(:olive), plants(:basil)]
    Plant.where(id: held).update_all(last_watered_at: 7.days.ago)
    spaces(:rosas_patio).update_columns(rain_expected_on: Date.current)

    space_loads = []
    ActiveSupport::Notifications.subscribed(->(*, payload) { space_loads << payload[:sql] if payload[:name] == 'Space Load' }, 'sql.active_record') do
      NotificationsSweeperJob.perform_now
    end

    assert_equal User.joins(:plants).distinct.count, space_loads.size
  end

  private def milestones_for(user, plant)
    user.notifications
        .where(type: 'AchievementNotifier::Notification')
        .joins(:event)
        .where(noticed_events: { record_type: 'Plant', record_id: plant.id })
  end

  # Scoped to one plant: a sweep run after time-travel can legitimately push
  # the user's OTHER plants into overdue, which would inflate a type-only count.
  private def water_due_rows(user, plant)
    user.notifications.joins(:event)
        .where(noticed_events: { type: 'CareDue::WaterNotifier', record_type: 'Plant', record_id: plant.id })
  end

  test 'the overdue day count follows calendar days' do
    travel_to Time.zone.local(2026, 6, 10, 8, 0) do
      plant = plants(:wilty)
      plant.update_columns(last_watered_at: Time.zone.local(2026, 5, 31, 23, 0), calculated_watering_days: 7)

      NotificationsSweeperJob.perform_now

      water_due = plant.space.user.notifications.find_by!(type: 'CareDue::WaterNotifier::Notification')
      assert_equal 3, water_due.event.params[:days_overdue]
    end
  end
end
