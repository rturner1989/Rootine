# frozen_string_literal: true

require 'test_helper'

# rubocop:disable-next Rails/SkipsModelValidations -- update_columns seeds cached aggregate counters under test
class CareLogTest < ActiveSupport::TestCase
  include ActiveJob::TestHelper

  setup do
    @plant = plants(:sir_plantalot)
  end

  test 'valid care log' do
    log = @plant.care_logs.new(care_type: 'watering', performed_at: Time.current)
    assert log.valid?
  end

  test 'requires care_type' do
    log = @plant.care_logs.new(performed_at: Time.current)
    assert_not log.valid?
    assert_includes log.errors[:care_type], "can't be blank"
  end

  test 'care_type must be watering or feeding' do
    log = @plant.care_logs.new(care_type: 'singing', performed_at: Time.current)
    assert_not log.valid?
    assert_includes log.errors[:care_type], 'is not included in the list'
  end

  test 'defaults performed_at to now when not specified' do
    log = @plant.care_logs.create!(care_type: 'watering')

    assert_in_delta Time.current, log.performed_at, 2.seconds
  end

  test 'watering log updates plant last_watered_at' do
    time = Time.current
    @plant.care_logs.create!(care_type: 'watering', performed_at: time)

    assert_in_delta time, @plant.reload.last_watered_at, 2.seconds
  end

  test 'feeding log updates plant last_fed_at' do
    time = Time.current
    @plant.care_logs.create!(care_type: 'feeding', performed_at: time)

    assert_in_delta time, @plant.reload.last_fed_at, 2.seconds
  end

  test 'an older watering is recorded but leaves the plant\'s anchor where it was' do
    anchor = 1.day.ago
    @plant.update!(last_watered_at: anchor)

    log = @plant.care_logs.create!(care_type: CareLog::WATERING, performed_at: 5.days.ago)

    assert log.persisted?
    assert_in_delta anchor, @plant.reload.last_watered_at, 1.second
  end

  test 'an older feeding is recorded but leaves the plant\'s anchor where it was' do
    anchor = 1.day.ago
    @plant.update!(last_fed_at: anchor)

    log = @plant.care_logs.create!(care_type: CareLog::FEEDING, performed_at: 5.days.ago)

    assert log.persisted?
    assert_in_delta anchor, @plant.reload.last_fed_at, 1.second
  end

  test 'a newer backdated watering still moves the anchor forward' do
    @plant.update!(last_watered_at: 10.days.ago)
    performed_at = 4.days.ago

    @plant.care_logs.create!(care_type: CareLog::WATERING, performed_at: performed_at)

    assert_in_delta performed_at, @plant.reload.last_watered_at, 1.second
  end

  test 'a log dated exactly at the current anchor saves and keeps the anchor' do
    anchor = 2.days.ago.change(usec: 0)
    @plant.update!(last_watered_at: anchor, last_fed_at: anchor)

    @plant.care_logs.create!(care_type: CareLog::WATERING, performed_at: anchor)
    @plant.care_logs.create!(care_type: CareLog::FEEDING, performed_at: anchor)

    assert_equal anchor, @plant.reload.last_watered_at
    assert_equal anchor, @plant.last_fed_at
  end

  test 'rejects performed_at in the future' do
    log = @plant.care_logs.new(care_type: CareLog::WATERING, performed_at: 1.day.from_now)

    assert_not log.valid?
    assert_includes log.errors[:performed_at], "can't be in the future"
  end

  test 'rejects performed_at more than 12 months ago' do
    log = @plant.care_logs.new(care_type: CareLog::WATERING, performed_at: 13.months.ago)

    assert_not log.valid?
    assert_includes log.errors[:performed_at], "can't be more than 12 months ago"
  end

  test 'chronological scope orders by performed_at descending' do
    logs = @plant.care_logs.chronological
    assert logs.first.performed_at > logs.last.performed_at
  end

  test 'create unlocks streak_7 achievement when streak hits 7 days' do
    user = @plant.space.user
    Achievement.where(user: user).destroy_all
    CareLog.where(plant: user.plants).destroy_all
    user.update_columns(current_care_streak_days: 0, longest_care_streak_days: 0, last_care_logged_on: nil)

    perform_enqueued_jobs do
      (1..6).each do |offset|
        @plant.care_logs.create!(care_type: 'watering', performed_at: (Date.current - offset).to_time + 9.hours)
      end
    end
    # Streak update logic from CareLog uses Date.current, not performed_at,
    # so the dated rows above don't actually grow the cached streak counter.
    # Drive it directly to the threshold-1 state for the assertion.
    user.update_columns(current_care_streak_days: 6, last_care_logged_on: Date.current - 1)
    assert_equal 0, user.achievements.where(kind: 'care_streak_7').count

    perform_enqueued_jobs do
      @plant.care_logs.create!(care_type: 'watering', performed_at: Time.current)
    end
    assert_equal 1, user.achievements.where(kind: 'care_streak_7').count
  end

  test 'create does not duplicate streak_7 on subsequent same-day logs' do
    user = @plant.space.user
    Achievement.where(user: user).destroy_all
    CareLog.where(plant: user.plants).destroy_all
    user.update_columns(current_care_streak_days: 6, longest_care_streak_days: 6, last_care_logged_on: Date.current - 1)

    perform_enqueued_jobs do
      @plant.care_logs.create!(care_type: 'watering', performed_at: Time.current)
      @plant.care_logs.create!(care_type: 'feeding', performed_at: Time.current)
    end

    assert_equal 1, user.achievements.where(kind: 'care_streak_7').count
  end

  test 'watering clears the plant\'s water-due notification' do
    user = @plant.space.user
    @plant.update!(last_watered_at: 60.days.ago, calculated_watering_days: 7)
    NotificationsSweeperJob.perform_now
    water_due = user.notifications.find_by!(type: 'CareDue::WaterNotifier::Notification')

    @plant.care_logs.create!(care_type: CareLog::WATERING)

    assert_not Noticed::Notification.exists?(water_due.id)
  end

  test 'watering leaves the feed-due notification alone' do
    user = @plant.space.user
    @plant.update!(last_fed_at: 200.days.ago, calculated_feeding_days: 30)
    NotificationsSweeperJob.perform_now
    feed_due = user.notifications.find_by!(type: 'CareDue::FeedNotifier::Notification')

    @plant.care_logs.create!(care_type: CareLog::WATERING)

    assert Noticed::Notification.exists?(feed_due.id)
  end

  test 'backdated watering that leaves the plant overdue keeps the notification' do
    user = @plant.space.user
    @plant.update!(last_watered_at: 60.days.ago, calculated_watering_days: 7)
    NotificationsSweeperJob.perform_now
    water_due = user.notifications.find_by!(type: 'CareDue::WaterNotifier::Notification')

    @plant.care_logs.create!(care_type: CareLog::WATERING, performed_at: 30.days.ago)

    assert Noticed::Notification.exists?(water_due.id)
  end

  test 'watering one plant leaves another plant\'s water-due notification alone' do
    user = @plant.space.user
    other = plants(:wilty)
    other.update!(last_watered_at: 60.days.ago, calculated_watering_days: 7)
    NotificationsSweeperJob.perform_now
    other_due = user.notifications.joins(:event)
                    .find_by!(noticed_events: { type: 'CareDue::WaterNotifier', record_id: other.id })

    @plant.care_logs.create!(care_type: CareLog::WATERING)

    assert Noticed::Notification.exists?(other_due.id)
  end

  test 'an older backdated watering leaves an overdue plant\'s notification in place' do
    user = @plant.space.user
    @plant.update!(last_watered_at: 20.days.ago, calculated_watering_days: 7)
    NotificationsSweeperJob.perform_now
    water_due = user.notifications.find_by!(type: 'CareDue::WaterNotifier::Notification')

    @plant.care_logs.create!(care_type: CareLog::WATERING, performed_at: 25.days.ago)

    assert Noticed::Notification.exists?(water_due.id)
    assert_equal :overdue, @plant.reload.water_status
  end

  test 'watering a day late marks the rescue at the watering\'s time, and on the due day does not' do
    travel_to Time.zone.local(2026, 6, 10, 8, 0) do
      @plant.update!(last_watered_at: 7.days.ago)
      @plant.care_logs.create!(care_type: CareLog::WATERING)

      assert_nil @plant.reload.recovering_since

      @plant.update!(last_watered_at: 8.days.ago)
      @plant.care_logs.create!(care_type: CareLog::WATERING)

      assert_equal Time.current, @plant.reload.recovering_since
    end
  end

  test 'a late watering logged for an earlier day marks the rescue on that day' do
    travel_to Time.zone.local(2026, 6, 10, 8, 0) do
      @plant.update!(last_watered_at: 12.days.ago)
      @plant.care_logs.create!(care_type: CareLog::WATERING, performed_on: 2.days.ago.to_date)

      assert_equal Time.zone.local(2026, 6, 8, 12), @plant.reload.recovering_since
    end
  end

  test 'feeding and an older backdated watering leave recovering_since alone' do
    @plant.update!(last_watered_at: 20.days.ago)

    @plant.care_logs.create!(care_type: CareLog::FEEDING)
    @plant.care_logs.create!(care_type: CareLog::WATERING, performed_at: 25.days.ago)

    assert_nil @plant.reload.recovering_since
  end

  test 'late is judged by the day in the current zone, not the UTC day' do
    Time.use_zone('Pacific/Kiritimati') do
      travel_to Time.zone.local(2026, 6, 10, 8, 0) do
        assert_equal Date.new(2026, 6, 9), Time.current.utc.to_date
        @plant.update!(last_watered_at: Time.zone.local(2026, 6, 2, 20))
        @plant.care_logs.create!(care_type: CareLog::WATERING)

        assert_equal Time.current, @plant.reload.recovering_since
      end
    end
  end

  test 'narration can be 255 characters and no longer' do
    assert @plant.care_logs.new(care_type: CareLog::WATERING, narration: 'x' * 255).valid?

    log = @plant.care_logs.new(care_type: CareLog::WATERING, narration: 'x' * 256)

    assert_not log.valid?
    assert log.errors[:narration].present?
  end

  test 'a log a person made says so and has no rainfall' do
    json = @plant.care_logs.create!(care_type: CareLog::WATERING).as_json

    assert_equal ['user', nil], json.values_at(:source, :rainfall_mm)
  end

  test 'a log that belongs to a rainy day says rain, with the millimetres as a JSON number' do
    rain_day = users(:john).rain_days.create!(fell_on: Date.yesterday, rainfall_mm: 6.8, occurred_at: Date.yesterday.noon)
    log = @plant.care_logs.create!(care_type: CareLog::WATERING, performed_at: rain_day.occurred_at, rain_day: rain_day)

    assert_equal ['rain', 6.8], JSON.parse(log.to_json).values_at('source', 'rainfall_mm')
  end
end
