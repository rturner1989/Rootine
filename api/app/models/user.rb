# frozen_string_literal: true

# == Schema Information
#
# Table name: users
#
#  id                        :bigint           not null, primary key
#  care_logs_count           :integer          default(0), not null
#  current_care_streak_days  :integer          default(0), not null
#  current_login_streak_days :integer          default(0), not null
#  email                     :string           not null
#  home_view                 :string           default("house"), not null
#  last_care_logged_on       :date
#  last_login_on             :date
#  latitude                  :decimal(9, 6)
#  location_label            :string
#  longest_care_streak_days  :integer          default(0), not null
#  longest_login_streak_days :integer          default(0), not null
#  longitude                 :decimal(9, 6)
#  name                      :string           not null
#  notify_achievements       :boolean          default(TRUE), not null
#  notify_care_reminders     :boolean          default(TRUE), not null
#  onboarding_completed_at   :datetime
#  onboarding_intent         :string
#  onboarding_step_reached   :integer          default(0), not null
#  password_digest           :string           not null
#  pinned_entry_kinds        :string           default([]), not null, is an Array
#  plants_count              :integer          default(0), not null
#  rain_checked_on           :date
#  timezone                  :string           default("UTC")
#  created_at                :datetime         not null
#  updated_at                :datetime         not null
#
# Indexes
#
#  index_users_on_email  (email) UNIQUE
#
class User < ApplicationRecord
  has_secure_password

  has_many :spaces, dependent: :destroy
  has_many :plants, through: :spaces
  has_many :care_logs, through: :plants
  has_many :plant_photos, through: :plants
  # Through the user, not plants: a note about the whole house has no plant.
  has_many :journal_entries, dependent: :destroy
  # After spaces: destroying those removes the care logs that point here.
  has_many :rain_days, dependent: :destroy
  has_many :refresh_tokens, dependent: :destroy
  has_many :password_reset_tokens, dependent: :destroy
  has_many :notifications, as: :recipient, class_name: 'Noticed::Notification', dependent: :destroy
  has_many :achievements, dependent: :destroy

  has_one_attached :avatar

  # Onboarding intent — picks the wizard's branch (mockup 19) and where it
  # ends. After onboarding nothing reads it; Me only displays it. Symbol keys
  # are the canonical DB values; the strings are the intent picker's labels.
  USER_INTENT_LABELS = {
    forgetful: 'I keep forgetting',
    just_starting: "I'm just starting",
    sick_plant: 'My plant is sick',
    browsing: 'Just browsing'
  }.freeze

  HOME_VIEW_LABELS = {
    house: 'House',
    simple: 'Simple'
  }.freeze

  PINNABLE_ENTRY_KINDS = JournalEntry::OPTIONAL_KINDS

  # Common passwords that satisfy the length + letter + digit rules but are
  # still trivially guessable. Stored in a Set for O(1) lookup and compared
  # case-insensitively (downcased input against downcased entries). Not
  # exhaustive — just the handful that would otherwise slip past our other
  # rules. Extend as we see abuse.
  COMMON_PASSWORDS = Set[
    'password1', 'password12', 'password123', 'password1234',
    'qwerty123', 'qwerty1234', 'qwertyuiop',
    'welcome1', 'welcome123', 'letmein1', 'letmein123',
    'admin123', 'administrator1',
    'iloveyou1', 'iloveyou123',
    'monkey123', 'dragon123', 'master123', 'shadow123',
    'superman1', 'batman123', 'football1', 'baseball1',
    'princess1', 'sunshine1', 'trustno1',
    'zaq12wsx', '1qaz2wsx', 'qazwsx123', 'asdf1234',
    'p@ssword1', 'passw0rd1', 'passw0rd123',
    'changeme1'
  ].freeze
  private_constant :COMMON_PASSWORDS

  # Smaller than a plant photo: an avatar is only ever rendered at 120px.
  AVATAR_MAX_BYTES = 5.megabytes
  MINIMUM_PASSWORD_LENGTH = 8

  # `unknown` is omitted — skipping it from the average lets a freshly-
  # added plant (no feed signal yet) not drag the score to half-dead.
  VITALITY_STATUS_SCORE = {
    healthy: 100,
    due_soon: 75,
    due_today: 50,
    overdue: 25
  }.freeze

  # Coordinates the weather backend should query for this user. Falls
  # back to Greenwich (51.4779, -0.0015) when the user hasn't set a
  # location — gives weather widgets something to render rather than a
  # null state until the user sets one on Me.
  GREENWICH_FALLBACK = { latitude: 51.4779, longitude: -0.0015, label: 'Greenwich (default)', default: true }.freeze
  SAVED_LOCATION_LABEL = 'Your location'

  # How long a notification lingers after the user has read it. Measured from
  # read_at, not created_at, so the week starts when it was actually seen —
  # otherwise something read on day six vanishes the next morning. Unread rows
  # never roll off: an achievement fires once, so ageing one out unread means
  # it is never seen at all. The Journal remains the permanent archive.
  NOTIFICATION_WINDOW = 7.days

  # The hour of a person's own day from which the rain job may handle them.
  RAIN_CHECK_HOUR = 5

  # Notification types each preference silences. Keyed by the column so
  # adding a preference is one entry, not a new branch.
  MUTED_NOTIFICATION_TYPES = {
    notify_care_reminders: %w[
      CareDue::WaterNotifier::Notification
      CareDue::FeedNotifier::Notification
      RainDayNotifier::Notification
    ],
    notify_achievements: ['AchievementNotifier::Notification']
  }.freeze

  # validate: { allow_nil: true } turns an invalid assignment into a 422 validation
  # error instead of the default ArgumentError that would surface as a 500. allow_nil
  # because nil is the meaningful "user hasn't picked yet" state — only out-of-list
  # strings (e.g. "garbage") should fail validation.
  enum :onboarding_intent, USER_INTENT_LABELS.keys.index_with(&:to_s), validate: { allow_nil: true }

  enum :home_view, HOME_VIEW_LABELS.keys.index_with(&:to_s), prefix: true, validate: true

  normalizes :email, with: ->(email) { email.strip.downcase }
  normalizes :pinned_entry_kinds, with: ->(kinds) { kinds.uniq }

  scope :with_saved_location, -> { where.not(latitude: nil).where.not(longitude: nil) }
  scope :reached_by_rain, -> { with_saved_location.where(id: Space.reached_by_rain.joins(:plants).select(:user_id)) }

  validates :email, presence: true, uniqueness: true, format: { with: URI::MailTo::EMAIL_REGEXP }
  validates :name, presence: true
  validates :onboarding_step_reached, numericality: { greater_than_or_equal_to: 0, only_integer: true }
  validates :password, length: { minimum: MINIMUM_PASSWORD_LENGTH }, if: -> { new_record? || !password.nil? }
  validate :password_composition, if: -> { password.present? }
  validate :password_not_common, if: -> { password.present? }
  validates :pinned_entry_kinds, inclusion: { in: PINNABLE_ENTRY_KINDS }
  validates :avatar, attached_image: { max_bytes: AVATAR_MAX_BYTES }
  validate :timezone_must_exist, if: :will_save_change_to_timezone?

  # Every active link, not just one that was used: an older email must not be
  # able to set the password again after the owner has changed it, or open the
  # account once its address has moved.
  after_update :consume_reset_links, if: -> { saved_change_to_email? || saved_change_to_password_digest? }

  # Prepended so it runs before `notifications` is destroyed, while the
  # event ids can still be found through them.
  before_destroy :destroy_notification_events, prepend: true

  def onboarded?
    onboarding_completed_at.present?
  end

  def complete_onboarding!
    return if onboarded?

    update!(onboarding_completed_at: Time.current)
  end

  # Disconnects every cable connection, the kept device's included — its
  # cookie is still usable, so it reconnects on its own. Revoked devices
  # are rejected when they try.
  def revoke_sessions!(except: nil)
    # rubocop:disable-next Rails/SkipsModelValidations -- bulk revoke; already-revoked rows keep their revoked_at
    refresh_tokens.where(revoked_at: nil).where.not(id: except&.id).update_all(revoked_at: Time.current)
    ActionCable.server.remote_connections.where(current_user: self).disconnect
  end

  # False with no errors when the link is no longer good. Checked again under the
  # lock: an email or password change landing at the same moment uses the link
  # up, and must win.
  def reset_password(token, password_attributes)
    with_lock { token.reload.usable? && update(password_attributes) }
  end

  # Cached aggregate columns maintained by callbacks (Plant + CareLog +
  # auth touch). Reads are O(1). If the cache ever drifts (manual SQL
  # inserts, fixture loads, etc.), call recompute_aggregates! to rebuild
  # from raw data. Login streak has no raw source — it's tracked solely
  # through the touch path, so recompute leaves it alone.
  #
  # Days are the user's calendar days, as in the live bump path (which runs
  # inside the request's user zone): a log at 23:30 in Sydney is that day,
  # not the UTC day before it.
  def recompute_aggregates!
    Time.use_zone(time_zone) do
      dates = distinct_care_log_dates
      # rubocop:disable-next Rails/SkipsModelValidations -- cached aggregate columns
      update_columns(
        plants_count: plants.count,
        care_logs_count: care_logs.by_person.count,
        current_care_streak_days: recompute_current_care_streak(dates),
        longest_care_streak_days: recompute_longest_care_streak(dates),
        last_care_logged_on: dates.last
      )
    end
  end

  # Bumps care streak based on `last_care_logged_on` vs today.
  # Called from CareLog#after_create_commit. O(1) — never scans care_logs.
  def bump_care_streak_for_today!
    new_streak = compute_bumped_streak(current_care_streak_days, last_care_logged_on)
    # rubocop:disable-next Rails/SkipsModelValidations -- cached aggregate columns
    update_columns(
      current_care_streak_days: new_streak,
      longest_care_streak_days: [longest_care_streak_days, new_streak].max,
      last_care_logged_on: Date.current
    )
  end

  # Bumps login streak based on `last_login_on` vs today. Called from
  # BaseController#touch_user_login on the first authenticated request
  # of each calendar day (refresh-token-driven sessions count too —
  # any user-driven authenticated request triggers it).
  def mark_logged_in_today!
    return if last_login_on == Date.current

    new_streak = compute_bumped_streak(current_login_streak_days, last_login_on)
    # rubocop:disable-next Rails/SkipsModelValidations -- cached aggregate columns
    update_columns(
      current_login_streak_days: new_streak,
      longest_login_streak_days: [longest_login_streak_days, new_streak].max,
      last_login_on: Date.current
    )
  end

  # Lazy-decay accessor: returns 0 if the cached streak has staled past
  # the gap threshold (last activity was older than yesterday). Use this
  # for display + dashboard payloads. Achievement conditions can read
  # the raw column since they're checked at bump time when cache is
  # fresh.
  def effective_current_care_streak_days
    return 0 unless last_care_logged_on
    return 0 if last_care_logged_on < Date.current - 1

    current_care_streak_days
  end

  def effective_current_login_streak_days
    return 0 unless last_login_on
    return 0 if last_login_on < Date.current - 1

    current_login_streak_days
  end

  def time_zone
    ActiveSupport::TimeZone[timezone.to_s] || Time.zone_default
  end

  def weather_location
    if latitude.present? && longitude.present?
      { latitude: latitude.to_f, longitude: longitude.to_f, label: location_label.presence || SAVED_LOCATION_LABEL, default: false }
    else
      GREENWICH_FALLBACK
    end
  end

  # True once per calendar day of the person's, from RAIN_CHECK_HOUR. Taken
  # before the weather is asked for, and only if the date is still the one
  # loaded here, so of two overlapping runs one gets it. Whatever then goes
  # wrong, the day is spent.
  def claim_rain_check
    now = Time.current.in_time_zone(time_zone)
    return if now.hour < RAIN_CHECK_HOUR
    return if rain_checked_on && rain_checked_on >= now.to_date

    # rubocop:disable-next Rails/SkipsModelValidations -- compare and set in one statement
    self.class.where(id: id, rain_checked_on: rain_checked_on).update_all(rain_checked_on: now.to_date) == 1
  end

  # Today is the saved location's, from the forecast itself. Written on a dry day
  # too: where the location is a day ahead, the last mark can still be in force.
  def expect_rain(weather)
    today = weather[:today]
    rain_probability = weather[:days].dig(today, :rain_probability)
    rain_likely = rain_probability.present? && rain_probability >= Space::RAIN_EXPECTED_PROBABILITY

    # rubocop:disable-next Rails/SkipsModelValidations -- one statement, so a space closed to rain meanwhile is not marked
    spaces.reached_by_rain.update_all(rain_expected_on: (today if rain_likely))
    clear_held_water_reminders if rain_likely
  end

  # Today's date too: where the location is a day ahead, that is the mark that
  # has been in force since midnight.
  def spaces_held_until_today
    today = Time.current.in_time_zone(time_zone).to_date
    spaces.where(rain_expected_on: today.yesterday..today)
  end

  # Sent as a hold ends, because the daily sweep can be most of a day away: in
  # the Americas it runs at night, while the hold is still in force. A plant that
  # kept its reminder was never held, and only the sweep refreshes those.
  def resume_water_reminders(space_ids)
    return unless notify_care_reminders?

    Time.use_zone(time_zone) do
      due = plants.includes(:space).where(space_id: space_ids).select(&:needs_water?)
      reminded = Noticed::Event.where(type: 'CareDue::WaterNotifier', record: due).pluck(:record_id)
      due.reject { |plant| plant.id.in?(reminded) }.each do |plant|
        CareDue::WaterNotifier.remind(self, plant, days_until: plant.days_until_water)
      end
    end
  end

  # Muting hides a family's existing notifications as well as stopping new
  # ones — a switch that leaves the drawer unchanged reads as broken. Both
  # filters hide rather than delete: unmuting restores, and the Journal
  # still carries anything the window has rolled off.
  #
  # Every notification read path goes through here: the drawer, the bell
  # count and mark-all-read must agree, or the badge counts rows the
  # drawer won't show.
  def visible_notifications
    recent = notifications.where(read_at: NOTIFICATION_WINDOW.ago..).or(notifications.unread)
    muted_types = MUTED_NOTIFICATION_TYPES.flat_map { |preference, types| public_send(preference) ? [] : types }
    return recent if muted_types.empty?

    recent.where.not(type: muted_types)
  end

  def unread_notifications_count
    visible_notifications.unread.count
  end

  # The drawer loads only the newest rows, so the counts it shows come from
  # here rather than from what it loaded.
  def notification_counts
    totals = visible_notifications.group(:type).count
    unread = visible_notifications.unread.group(:type).count

    {
      unread_count: unread.values.sum,
      week_count: visible_notifications.where(created_at: NOTIFICATION_WINDOW.ago..).count,
      kind_counts: totals.to_h { |type, total| [ApplicationNotifier.kind_for(type), { total: total, unread: unread.fetch(type, 0) }] }
    }
  end

  def vitality_percent
    return 0 if plants.none?

    scored = plants.includes(:species).flat_map do |plant|
      [VITALITY_STATUS_SCORE[plant.water_status], VITALITY_STATUS_SCORE[plant.feed_status]]
    end.compact
    return 0 if scored.empty?

    (scored.sum.to_f / scored.size).round
  end

  # Care tasks (water + feed) due on or before the given date across
  # every plant the user owns. Drives the Today rituals card; pass
  # Date.current for "today's rituals" or any date the calendar
  # selects.
  def tasks_on(date)
    plants.includes(:space, :species).flat_map { |plant| plant.tasks_on(date) }
  end

  # Proxy rather than redirect, same as PlantPhoto#image_url — the
  # redirect controller's 302 points at a host-dependent disk URL the
  # browser can't reach from behind the dev/prod reverse proxy.
  def avatar_url
    return nil unless avatar.attached?

    Rails.application.routes.url_helpers.rails_storage_proxy_url(avatar, only_path: true)
  end

  # `stats:` is opt-in because #stats walks the user's plants. Every endpoint
  # that renders a user passes it: the client keeps one profile cache, fills it
  # from any of those responses, and rejects one without stats.
  def as_json(options = {})
    location = weather_location
    payload = {
      id: id,
      email: email,
      name: name,
      timezone: timezone,
      onboarded: onboarded?,
      onboarding_intent: onboarding_intent,
      onboarding_step_reached: onboarding_step_reached,
      avatar_url: avatar_url,
      latitude: latitude&.to_f,
      longitude: longitude&.to_f,
      location_label: location[:label],
      location_is_default: location[:default],
      notify_care_reminders: notify_care_reminders,
      notify_achievements: notify_achievements,
      joined_on: created_at.to_date,
      home_view: home_view,
      pinned_entry_kinds: pinned_entry_kinds
    }
    payload[:stats] = stats if options[:stats]
    payload
  end

  def stats
    {
      care_streak_days: effective_current_care_streak_days,
      login_streak_days: effective_current_login_streak_days,
      plants_count: plants_count,
      care_logs_count: care_logs_count,
      vitality_percent: vitality_percent
    }
  end

  private def consume_reset_links
    # rubocop:disable-next Rails/SkipsModelValidations -- bulk consume; used links keep their used_at
    password_reset_tokens.active.update_all(used_at: Time.current)
  end

  # "Due" compares the user's calendar days, and a job has no zone set.
  private def clear_held_water_reminders
    Time.use_zone(time_zone) do
      held_plants = plants.includes(:space).select(&:left_to_rain?)
      Noticed::Event.where(type: 'CareDue::WaterNotifier', record: held_plants).destroy_all
    end
  end

  # A user-level achievement's event has no plant to cascade through, so
  # without this it outlives the account. Every event has one recipient,
  # and destroying it deletes its notifications.
  #
  # Plants are locked first, as everything that writes a reminder does, or this
  # could deadlock with the daily sweep.
  private def destroy_notification_events
    plants.in_lock_order.pluck(:id)
    Noticed::Event.where(id: notifications.select(:event_id)).destroy_all
  end

  # Password must contain at least one letter and at least one digit.
  # Two separate errors so the user sees which piece is missing, not a
  # vague "too weak". Symbols route to the locale file for wording.
  private def password_composition
    errors.add(:password, :missing_letter) unless password.match?(/[A-Za-z]/)
    errors.add(:password, :missing_digit) unless password.match?(/\d/)
  end

  # Accepts any IANA name tzinfo knows (what browsers report), plus Rails'
  # own zone names.
  private def timezone_must_exist
    errors.add(:timezone, :invalid) unless ActiveSupport::TimeZone[timezone.to_s]
  end

  private def password_not_common
    errors.add(:password, :too_common) if COMMON_PASSWORDS.include?(password.downcase)
  end

  # Sorted (asc) distinct dates this user has care-logged on, in their zone.
  # performed_at is stored as UTC without a zone, hence the double AT TIME ZONE.
  private def distinct_care_log_dates
    local_date = self.class.sanitize_sql_array(
      ["DISTINCT DATE(performed_at AT TIME ZONE 'UTC' AT TIME ZONE ?)", time_zone.tzinfo.identifier]
    )
    care_logs.by_person.where.not(performed_at: nil).pluck(Arel.sql(local_date)).sort
  end

  # Shared bump logic for any streak (care or login). Returns the new
  # streak value based on the last-activity date relative to today.
  private def compute_bumped_streak(current, last_date)
    today = Date.current
    return current if last_date == today # same-day, no change
    return current + 1 if last_date == today - 1 # consecutive day, +1

    1 # gap → reset
  end

  private def recompute_current_care_streak(dates)
    return 0 if dates.empty?

    today = Date.current
    expected = if dates.last == today
      today
    elsif dates.last == today - 1
      today - 1
    end
    return 0 unless expected

    streak = 0
    dates.reverse_each do |date|
      break unless date == expected

      streak += 1
      expected -= 1
    end
    streak
  end

  private def recompute_longest_care_streak(dates)
    return 0 if dates.empty?

    longest = 1
    current = 1
    dates.each_cons(2) do |earlier, later|
      if later == earlier + 1
        current += 1
        longest = current if current > longest
      else
        current = 1
      end
    end
    longest
  end
end
