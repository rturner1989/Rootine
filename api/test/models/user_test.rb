# frozen_string_literal: true

require 'test_helper'

# rubocop:disable-next Rails/SkipsModelValidations -- update_columns seeds cached streak counters under test
class UserTest < ActiveSupport::TestCase
  include ActionDispatch::TestProcess::FixtureFile
  include ActionCable::TestHelper

  test 'valid user' do
    user = User.new(email: 'test@example.com', name: 'Test', password: 'greenthumb99',
                    password_confirmation: 'greenthumb99')
    assert user.valid?
  end

  test 'requires email' do
    user = User.new(name: 'Test', password: 'greenthumb99', password_confirmation: 'greenthumb99')
    assert_not user.valid?
    assert_includes user.errors[:email], "can't be blank"
  end

  test 'requires unique email' do
    User.create!(email: 'test@example.com', name: 'Test', password: 'greenthumb99', password_confirmation: 'greenthumb99')
    user = User.new(email: 'test@example.com', name: 'Test2', password: 'greenthumb99',
                    password_confirmation: 'greenthumb99')
    assert_not user.valid?
    assert_includes user.errors[:email], 'has already been taken'
  end

  test 'requires name' do
    user = User.new(email: 'test@example.com', password: 'greenthumb99', password_confirmation: 'greenthumb99')
    assert_not user.valid?
    assert_includes user.errors[:name], "can't be blank"
  end

  test 'requires password with minimum length' do
    user = User.new(email: 'test@example.com', name: 'Test', password: 'short', password_confirmation: 'short')
    assert_not user.valid?
    assert_includes user.errors[:password], 'is too short (minimum is 8 characters)'
  end

  test 'requires password to contain at least one letter' do
    user = User.new(email: 'test@example.com', name: 'Test', password: '12345678',
                    password_confirmation: '12345678')
    assert_not user.valid?
    assert_includes user.errors[:password], 'must contain at least one letter'
  end

  test 'requires password to contain at least one number' do
    user = User.new(email: 'test@example.com', name: 'Test', password: 'abcdefgh',
                    password_confirmation: 'abcdefgh')
    assert_not user.valid?
    assert_includes user.errors[:password], 'must contain at least one number'
  end

  test 'rejects passwords on the common-passwords blocklist' do
    user = User.new(email: 'test@example.com', name: 'Test', password: 'password123',
                    password_confirmation: 'password123')
    assert_not user.valid?
    assert_includes user.errors[:password], 'is too common — pick something less guessable'
  end

  test 'common-password check is case-insensitive' do
    user = User.new(email: 'test@example.com', name: 'Test', password: 'Password123',
                    password_confirmation: 'Password123')
    assert_not user.valid?
    assert_includes user.errors[:password], 'is too common — pick something less guessable'
  end

  test 'accepts a password that meets all rules' do
    user = User.new(email: 'test@example.com', name: 'Test', password: 'greenthumb99',
                    password_confirmation: 'greenthumb99')
    assert user.valid?
  end

  test 'trims and downcases email before validating it' do
    user = User.new(email: ' JANE@Doe.COM ', name: 'Test', password: 'greenthumb99')

    assert_equal 'jane@doe.com', user.email
    assert_not user.valid?
    assert_equal ['has already been taken'], user.errors[:email]
  end

  test 'looks an email up through case and whitespace differences' do
    user = users(:john)
    assert_equal user, User.find_by(email: user.email.upcase)
    assert_equal user, User.find_by(email: "  #{user.email}  ")
  end

  test 'onboarded? is false for new users' do
    user = users(:john)
    assert_nil user.onboarding_completed_at
    assert_not user.onboarded?
  end

  test 'onboarded? becomes true once onboarding_completed_at is set' do
    user = users(:john)
    user.update!(onboarding_completed_at: Time.current)
    assert user.onboarded?
  end

  test 'complete_onboarding! sets the timestamp and flips onboarded?' do
    user = users(:john)
    assert_not user.onboarded?

    freeze_time do
      user.complete_onboarding!
      assert user.onboarded?
      assert_equal Time.current, user.onboarding_completed_at
    end
  end

  test 'complete_onboarding! is idempotent — does not bump the timestamp' do
    user = users(:john)
    user.complete_onboarding!
    original = user.onboarding_completed_at

    travel 1.day do
      user.complete_onboarding!
      assert_in_delta original.to_f, user.reload.onboarding_completed_at.to_f, 0.001
    end
  end

  test 'as_json exposes onboarded boolean' do
    user = users(:john)
    assert_equal false, user.as_json[:onboarded]

    user.update!(onboarding_completed_at: Time.current)
    assert_equal true, user.as_json[:onboarded]
  end

  test 'onboarding_intent enum stores the symbol key as its string in the DB' do
    user = users(:john)
    User::USER_INTENT_LABELS.each_key do |key|
      user.update!(onboarding_intent: key.to_s)
      assert_equal key.to_s, user.reload.onboarding_intent
    end
  end

  test 'onboarding_intent allows nil (the "hasn\'t picked yet" state)' do
    user = users(:john)
    user.onboarding_intent = nil
    assert user.valid?
  end

  test 'onboarding_intent rejects values outside the enum list' do
    user = users(:john)
    user.onboarding_intent = 'garbage'
    assert_not user.valid?
    assert_includes user.errors[:onboarding_intent], 'is not included in the list'
  end

  test 'every home view and every pinnable entry kind can be saved' do
    user = users(:john)
    User::HOME_VIEW_LABELS.each_key do |home_view|
      user.update!(home_view: home_view)
      assert_equal home_view.to_s, user.reload.home_view
    end

    user.update!(pinned_entry_kinds: User::PINNABLE_ENTRY_KINDS)
    assert_equal %w[repotted cutting pruned treated], user.reload.pinned_entry_kinds
  end

  test 'onboarding_step_reached defaults to 0' do
    assert_equal 0, User.new.onboarding_step_reached
  end

  test 'onboarding_step_reached rejects negative values' do
    user = users(:john)
    user.onboarding_step_reached = -1
    assert_not user.valid?
    assert_includes user.errors[:onboarding_step_reached], 'must be greater than or equal to 0'
  end

  test 'as_json exposes onboarding_intent and onboarding_step_reached' do
    user = users(:john)
    user.update!(onboarding_intent: 'forgetful', onboarding_step_reached: 3)
    json = user.as_json
    assert_equal 'forgetful', json[:onboarding_intent]
    assert_equal 3, json[:onboarding_step_reached]
  end

  test 'USER_INTENT_LABELS exposes the four canonical options' do
    assert_equal [:forgetful, :just_starting, :sick_plant, :browsing], User::USER_INTENT_LABELS.keys
  end

  test 'current_care_streak_days returns 0 when user has no plants' do
    user = User.create!(email: 'streaker@test.com', name: 'Streaker', password: 'greenthumb99')
    assert_equal 0, user.current_care_streak_days
    assert_equal 0, user.longest_care_streak_days
  end

  # Streak counters are cached columns now (maintained by callbacks).
  # Tests that seed historical care_logs with backdated performed_at
  # values call recompute_aggregates! to walk the raw data and populate
  # the cache. Live writes (a fresh CareLog#create) update the cache
  # incrementally via User#bump_care_streak_for_today!.

  test 'recompute_aggregates! sets current_streak to the consecutive-days count ending today' do
    user = users(:john)
    plant = user.plants.first
    CareLog.where(plant: user.plants).destroy_all
    [Date.current, Date.current - 1, Date.current - 2].each do |date|
      plant.care_logs.create!(care_type: 'watering', performed_at: [date.to_time + 9.hours, 1.minute.ago].min)
    end
    user.recompute_aggregates!
    assert_equal 3, user.current_care_streak_days
  end

  test 'recompute_aggregates! allows yesterday as the most recent date' do
    user = users(:john)
    plant = user.plants.first
    CareLog.where(plant: user.plants).destroy_all
    [Date.current - 1, Date.current - 2].each do |date|
      plant.care_logs.create!(care_type: 'watering', performed_at: [date.to_time + 9.hours, 1.minute.ago].min)
    end
    user.recompute_aggregates!
    assert_equal 2, user.current_care_streak_days
  end

  test 'recompute_aggregates! returns 0 when most recent care log is older than yesterday' do
    user = users(:john)
    plant = user.plants.first
    CareLog.where(plant: user.plants).destroy_all
    plant.care_logs.create!(care_type: 'watering', performed_at: (Date.current - 5).to_time + 9.hours)
    user.recompute_aggregates!
    assert_equal 0, user.current_care_streak_days
  end

  test 'recompute_aggregates! finds the longest historical run' do
    user = users(:john)
    plant = user.plants.first
    CareLog.where(plant: user.plants).destroy_all
    five_day_run = (10..14).map { |offset| Date.current - offset }
    two_day_run = [Date.current - 1, Date.current]
    (five_day_run + two_day_run).each do |date|
      plant.care_logs.create!(care_type: 'watering', performed_at: [date.to_time + 9.hours, 1.minute.ago].min)
    end
    user.recompute_aggregates!
    assert_equal 5, user.longest_care_streak_days
    assert_equal 2, user.current_care_streak_days
  end

  test "recompute_aggregates! counts care days in the user's time zone" do
    user = users(:john)
    user.update!(timezone: 'Australia/Sydney')
    plant = user.plants.first
    CareLog.where(plant: user.plants).destroy_all

    travel_to Time.utc(2026, 6, 12, 2) do # 12:00 on 12 June in Sydney
      # 23:30 on 10 June and 09:00 on 11 June in Sydney: both are 10 June in UTC.
      plant.care_logs.create!(care_type: 'watering', performed_at: Time.utc(2026, 6, 10, 13, 30))
      plant.care_logs.create!(care_type: 'watering', performed_at: Time.utc(2026, 6, 10, 23))

      user.recompute_aggregates!
    end

    assert_equal Date.new(2026, 6, 11), user.last_care_logged_on
    assert_equal 2, user.current_care_streak_days
    assert_equal 2, user.longest_care_streak_days
  end

  test 'bump_care_streak_for_today! increments when last_care_logged_on was yesterday' do
    user = users(:john)
    user.update_columns(current_care_streak_days: 5, longest_care_streak_days: 5, last_care_logged_on: Date.current - 1)
    user.bump_care_streak_for_today!
    assert_equal 6, user.current_care_streak_days
    assert_equal 6, user.longest_care_streak_days
    assert_equal Date.current, user.last_care_logged_on
  end

  test 'bump_care_streak_for_today! is a no-op when last_care_logged_on is today' do
    user = users(:john)
    user.update_columns(current_care_streak_days: 5, longest_care_streak_days: 5, last_care_logged_on: Date.current)
    user.bump_care_streak_for_today!
    assert_equal 5, user.current_care_streak_days
  end

  test 'bump_care_streak_for_today! resets to 1 when there is a gap' do
    user = users(:john)
    user.update_columns(current_care_streak_days: 5, longest_care_streak_days: 5, last_care_logged_on: Date.current - 3)
    user.bump_care_streak_for_today!
    assert_equal 1, user.current_care_streak_days
    assert_equal 5, user.longest_care_streak_days
  end

  test 'mark_logged_in_today! increments when last_login_on was yesterday' do
    user = users(:john)
    user.update_columns(current_login_streak_days: 3, longest_login_streak_days: 3, last_login_on: Date.current - 1)
    user.mark_logged_in_today!
    assert_equal 4, user.current_login_streak_days
    assert_equal 4, user.longest_login_streak_days
    assert_equal Date.current, user.last_login_on
  end

  test 'mark_logged_in_today! is a no-op when last_login_on is today (multi-login same day)' do
    user = users(:john)
    user.update_columns(current_login_streak_days: 7, longest_login_streak_days: 7, last_login_on: Date.current)
    user.mark_logged_in_today!
    assert_equal 7, user.current_login_streak_days
  end

  test 'mark_logged_in_today! resets to 1 when there is a gap' do
    user = users(:john)
    user.update_columns(current_login_streak_days: 7, longest_login_streak_days: 7, last_login_on: Date.current - 5)
    user.mark_logged_in_today!
    assert_equal 1, user.current_login_streak_days
    assert_equal 7, user.longest_login_streak_days
  end

  test 'effective_current_login_streak_days returns 0 when last_login_on older than yesterday' do
    user = users(:john)
    user.update_columns(current_login_streak_days: 7, last_login_on: Date.current - 3)
    assert_equal 0, user.effective_current_login_streak_days
  end

  test 'effective_current_login_streak_days returns cached value when last_login_on is today or yesterday' do
    user = users(:john)
    user.update_columns(current_login_streak_days: 7, last_login_on: Date.current)
    assert_equal 7, user.effective_current_login_streak_days

    user.update_columns(current_login_streak_days: 7, last_login_on: Date.current - 1)
    assert_equal 7, user.effective_current_login_streak_days
  end

  test 'effective_current_care_streak_days returns 0 when last_care_logged_on older than yesterday' do
    user = users(:john)
    user.update_columns(current_care_streak_days: 5, last_care_logged_on: Date.current - 3)
    assert_equal 0, user.effective_current_care_streak_days
  end

  # The filter matches on the type column by string. A renamed or
  # mistyped notifier would not raise — it would quietly stop muting, and
  # every other test would still pass.
  test 'MUTED_NOTIFICATION_TYPES names classes that actually exist' do
    User::MUTED_NOTIFICATION_TYPES.values.flatten.each do |type|
      assert type.safe_constantize, "#{type} is not a real class — the mute filter would silently stop working"
    end
  end

  test 'every notification preference in MUTED_NOTIFICATION_TYPES is a real column' do
    User::MUTED_NOTIFICATION_TYPES.each_key do |preference|
      assert_includes User.column_names, preference.to_s
    end
  end

  test 'visible_notifications returns everything when nothing is muted' do
    user = users(:john)
    assert user.notify_care_reminders
    assert user.notify_achievements
    assert_equal user.notifications.count, user.visible_notifications.count
  end

  test 'visible_notifications filters rather than deletes, so unmuting restores' do
    user = users(:john)
    deliver_water_due(user)
    before = user.visible_notifications.count

    user.update!(notify_care_reminders: false)
    assert_equal before - 1, user.visible_notifications.count
    assert_equal before, user.notifications.count, 'muting must not destroy the row'

    user.update!(notify_care_reminders: true)
    assert_equal before, user.visible_notifications.count
  end

  test 'visible_notifications hides every family that is muted at once' do
    user = users(:john)
    user.update!(notify_care_reminders: false, notify_achievements: false)
    muted = User::MUTED_NOTIFICATION_TYPES.values.flatten

    assert_equal 0, user.visible_notifications.where(type: muted).count
  end

  test 'visible_notifications rolls off notifications read longer ago than the window' do
    user = users(:john)
    deliver_water_due(user)
    stale = user.notifications.last
    stale.update!(read_at: (User::NOTIFICATION_WINDOW + 1.day).ago)

    assert_not_includes user.visible_notifications, stale
    assert_includes user.notifications, stale, 'roll-off must not destroy the row'
  end

  # Care-due re-fires daily while a plant is still due, so an aged-out unread
  # row costs nothing there. An achievement never re-fires — rolling it off
  # unread means the user never learns it happened.
  test 'an unread notification survives the window however old it is' do
    user = users(:john)
    deliver_water_due(user)
    stale = user.notifications.last
    stale.update!(created_at: 6.months.ago)

    assert_includes user.visible_notifications, stale
    assert_equal 1, user.unread_notifications_count
  end

  test 'a notification read inside the window is still visible' do
    user = users(:john)
    deliver_water_due(user)
    fresh = user.notifications.last
    fresh.update!(read_at: (User::NOTIFICATION_WINDOW - 1.hour).ago)

    assert_includes user.visible_notifications, fresh
  end

  # The window runs from read_at, so an old notification only just opened
  # gets its full seven days rather than vanishing the next morning.
  test 'an old notification read today survives' do
    user = users(:john)
    deliver_water_due(user)
    old_but_seen = user.notifications.last
    old_but_seen.update!(created_at: 6.months.ago, read_at: Time.current)

    assert_includes user.visible_notifications, old_but_seen
  end

  test 'roll-off still respects muting' do
    user = users(:john)
    deliver_water_due(user)
    unread_stale = user.notifications.last
    unread_stale.update!(created_at: 6.months.ago)
    user.update!(notify_care_reminders: false)

    assert_not_includes user.visible_notifications, unread_stale
  end

  private def deliver_water_due(user)
    plant = user.plants.first
    CareDue::WaterNotifier.with(
      record: plant,
      plant_id: plant.id,
      plant_nickname: plant.nickname,
      days_overdue: 3
    ).deliver(user)
  end

  test 'destroying a user removes their notification events, user-level ones included' do
    user = users(:john)
    AchievementNotifier.with(record: nil, achievement_id: 1, label: 'Streak', emoji: '⭐').deliver(user)
    deliver_water_due(user)
    event_ids = user.notifications.pluck(:event_id)

    user.destroy!

    assert_not Noticed::Event.exists?(id: event_ids)
    assert_not Noticed::Notification.exists?(event_id: event_ids)
  end

  test 'destroying a user locks their plants before touching a notification' do
    statements = []
    ActiveSupport::Notifications.subscribed(->(*, payload) { statements << payload[:sql] }, 'sql.active_record') { users(:john).destroy! }

    plants_locked = statements.index { |sql| sql.include?('FOR UPDATE OF plants') }
    first_notification = statements.index { |sql| sql.include?('noticed_') }
    assert_operator plants_locked, :<, first_notification
  end

  test 'destroying a user leaves other users\' notification events alone' do
    other = users(:jane)
    AchievementNotifier.with(record: nil, achievement_id: 1, label: 'Streak', emoji: '⭐').deliver(other)

    users(:john).destroy!

    assert_equal 1, other.notifications.count
  end

  test 'avatar_url is nil until an avatar is attached' do
    user = users(:john)
    assert_nil user.avatar_url

    user.avatar.attach(fixture_file_upload('test_plant.jpg', 'image/jpeg'))
    assert user.valid?
    assert_match %r{/rails/active_storage/}, user.avatar_url
  end

  test 'avatar accepts the image types a browser will render' do
    user = users(:john)
    user.avatar.attach(fixture_file_upload('test_plant.jpg', 'image/jpeg'))

    assert user.valid?, user.errors.full_messages.to_sentence
  end

  # The upload declares image/jpeg and is really a GIF. Active Storage
  # takes content_type from the declaration, so without an explicit
  # identify this passes on the client's word alone.
  test 'avatar is judged on its bytes, not the content type it claims' do
    user = users(:john)
    user.avatar.attach(fixture_file_upload('tiny.gif', 'image/jpeg'))

    assert_not user.valid?
    assert_includes user.errors[:avatar], 'must be a JPEG, PNG, WebP or HEIC image'
  end

  test 'avatar rejects an image over the size cap' do
    user = users(:john)
    oversized = StringIO.new(file_fixture('test_plant.jpg').binread + ('x' * User::AVATAR_MAX_BYTES))
    user.avatar.attach(io: oversized, filename: 'huge.jpg', content_type: 'image/jpeg')

    assert_not user.valid?
    assert_includes user.errors[:avatar], "must be smaller than #{User::AVATAR_MAX_BYTES / 1.megabyte}MB"
  end

  test 'as_json exposes avatar_url so the sidebar can render it' do
    user = users(:john)
    assert_includes user.as_json.keys, :avatar_url
  end

  test 'as_json omits stats by default so callers do not pay for a plants scan' do
    assert_not_includes users(:john).as_json.keys, :stats
  end

  test 'as_json includes stats when asked' do
    user = users(:john)
    assert_equal user.stats, user.as_json(stats: true)[:stats]
  end

  test 'reset_password refuses a link that was used up after it was loaded' do
    user = users(:john)
    _raw_token, token = PasswordResetToken.generate(user)
    assert_predicate token, :usable?
    User.find(user.id).update!(email: 'moved@doe.com')

    assert_not user.reset_password(token, password: 'newpassword1', password_confirmation: 'newpassword1')

    assert_empty user.errors
    assert user.reload.authenticate('greenthumb99')
  end

  test 'revoke_sessions! revokes every usable refresh token' do
    user = users(:john)
    _raw_a, token_a = RefreshToken.generate(user)
    _raw_b, token_b = RefreshToken.generate(user)

    user.revoke_sessions!

    assert_not token_a.reload.usable?
    assert_not token_b.reload.usable?
  end

  test 'revoke_sessions! keeps the excepted token usable' do
    user = users(:john)
    _raw_kept, kept = RefreshToken.generate(user)
    _raw_other, other = RefreshToken.generate(user)

    user.revoke_sessions!(except: kept)

    assert kept.reload.usable?
    assert_not other.reload.usable?
  end

  test "revoke_sessions! leaves other users' tokens alone" do
    _raw, janes = RefreshToken.generate(users(:jane))

    users(:john).revoke_sessions!

    assert janes.reload.usable?
  end

  test 'revoke_sessions! keeps the original revoked_at on already-revoked tokens' do
    user = users(:john)
    _raw, token = RefreshToken.generate(user)
    token.update!(revoked_at: 3.days.ago)
    original = token.revoked_at

    user.revoke_sessions!

    assert_equal original, token.reload.revoked_at
  end

  test "revoke_sessions! disconnects the user's realtime connections, and only theirs" do
    user = users(:john)

    assert_no_broadcasts("action_cable/#{users(:jane).to_gid_param}") do
      assert_broadcasts("action_cable/#{user.to_gid_param}", 1) do
        user.revoke_sessions!
      end
    end
  end

  test 'of two runs that loaded the same person, one gets the rain check' do
    travel_to Time.utc(2026, 12, 10, 5)
    first, second = Array.new(2) { User.find(users(:rosa).id) }

    assert first.claim_rain_check
    assert_not second.claim_rain_check
  end

  test 'the rain check opens at 5am on the person\'s own clock, whatever the zone' do
    openings = {
      'Pacific/Kiritimati' => Time.utc(2026, 12, 9, 15),
      'Pacific/Pago_Pago' => Time.utc(2026, 12, 10, 16),
      'Asia/Kathmandu' => Time.utc(2026, 12, 9, 23, 15),
      nil => Time.utc(2026, 12, 10, 5)
    }

    openings.each do |timezone, opens_at|
      # rubocop:disable-next Rails/SkipsModelValidations -- the column allows a null zone, which the validation refuses
      users(:rosa).update_columns(timezone: timezone, rain_checked_on: Date.new(2026, 12, 9))

      travel_to opens_at - 1.minute
      assert_not users(:rosa).claim_rain_check
      travel_to opens_at
      assert users(:rosa).claim_rain_check
      assert_equal Date.new(2026, 12, 10), users(:rosa).reload.rain_checked_on
    end
  end

  test 'the rain check happens once on the days the clocks change' do
    user = users(:rosa)
    user.update!(timezone: 'Europe/London')

    [Date.new(2026, 3, 29), Date.new(2026, 10, 25)].each do |clocks_change_on|
      midnight = clocks_change_on.in_time_zone('Europe/London')
      claimed_at = (0..30).map { |hours| midnight + hours.hours }.select do |moment|
        travel_to moment
        user.reload.claim_rain_check
      end

      assert_equal([[clocks_change_on, 5], [clocks_change_on + 1, 5]], claimed_at.map { |moment| [moment.to_date, moment.hour] })
    end
  end

  test 'moving to a zone where it is still yesterday does not earn a second rain check' do
    user = users(:rosa)
    user.update!(timezone: 'Pacific/Auckland', rain_checked_on: nil)
    travel_to Time.utc(2026, 12, 9, 16)
    assert user.claim_rain_check

    user.reload.update!(timezone: 'America/Los_Angeles')
    travel_to Time.utc(2026, 12, 9, 20)

    assert_not user.claim_rain_check
    assert_equal Date.new(2026, 12, 10), user.reload.rain_checked_on
  end
end
