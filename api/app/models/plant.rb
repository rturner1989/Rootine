# frozen_string_literal: true

# == Schema Information
#
# Table name: plants
#
#  id                       :bigint           not null, primary key
#  acquired_at              :date
#  calculated_feeding_days  :integer
#  calculated_watering_days :integer
#  last_fed_at              :datetime
#  last_watered_at          :datetime
#  nickname                 :string           not null
#  notes                    :text
#  recovering_since         :datetime
#  created_at               :datetime         not null
#  updated_at               :datetime         not null
#  space_id                 :bigint           not null
#  species_id               :bigint
#
# Indexes
#
#  index_plants_on_space_id    (space_id)
#  index_plants_on_species_id  (species_id)
#
# Foreign Keys
#
#  fk_rails_...  (space_id => spaces.id)
#  fk_rails_...  (species_id => species.id)
#
class Plant < ApplicationRecord
  belongs_to :space, counter_cache: true
  belongs_to :species, optional: true
  has_many :care_logs, dependent: :destroy
  # Photos before entries: an entry's photo points at it.
  has_many :plant_photos, dependent: :destroy
  # DISTINCT ON so loading it for a list reads one photo per plant, not all.
  has_one :latest_photo, -> { select('DISTINCT ON (plant_photos.plant_id) plant_photos.*').order(:plant_id, taken_at: :desc, id: :desc) },
          class_name: 'PlantPhoto', inverse_of: :plant, dependent: false
  has_many :journal_entries, dependent: :destroy
  has_many :achievements, as: :source, dependent: :destroy
  has_many :noticed_events, as: :record, class_name: 'Noticed::Event', dependent: :destroy

  delegate :user, to: :space

  DUE_STATUSES = [:overdue, :due_today].freeze
  WATER_DUE_SOON_DAYS = 2
  FEED_DUE_SOON_DAYS = 3
  RECOVERING_DAYS = 3
  OVERDUE = 'overdue'
  DUE_TODAY = 'due_today'
  SCHEDULED = 'scheduled'
  ANCHOR_LOOKBACK = 12.months
  ANNIVERSARY_DAYS = [30, 100].freeze
  OWN_PHOTO = 'own'
  SPECIES_PHOTO = 'species'

  scope :in_space, ->(space_id) { where(space_id: space_id) if space_id.present? }

  # Everything as_json reads.
  scope :with_display_records, -> {
    includes(:space, species: { image_attachment: :blob }, latest_photo: { image_attachment: :blob })
  }

  # Locked in one order, so two transactions over the same plants queue instead
  # of deadlocking. OF plants leaves a joined space unlocked.
  scope :in_lock_order, -> { order(:id).lock('FOR UPDATE OF plants') }

  validates :nickname, presence: true
  validate :space_must_be_active, if: :will_save_change_to_space_id?

  # last_watered_at is allow_nil because set_initial_watered_at fills it
  # at create time; last_fed_at is allow_nil because some species don't
  # feed. The bounds guard input, so they only run when the anchor changes:
  # a plant left unwatered for a year must still save, or it blocks its
  # space's environment edits (Space re-saves every plant it holds).
  validates :last_watered_at,
            comparison: { less_than_or_equal_to: -> { Time.current }, greater_than_or_equal_to: -> { ANCHOR_LOOKBACK.ago } },
            allow_nil: true,
            if: :last_watered_at_changed?
  validates :last_fed_at,
            comparison: { less_than_or_equal_to: -> { Time.current }, greater_than_or_equal_to: -> { ANCHOR_LOOKBACK.ago } },
            allow_nil: true,
            if: :last_fed_at_changed?
  validates :acquired_at,
            comparison: { less_than_or_equal_to: -> { Date.current }, message: :in_future },
            allow_nil: true,
            if: :acquired_at_changed?

  before_save :calculate_schedule, if: :should_recalculate?
  before_create :set_initial_watered_at
  # Ahead of deleting its care logs: undoing a rainy day locks the plant and then
  # deletes a log, and the opposite order here could deadlock with it.
  before_destroy :lock_row, prepend: true
  after_create_commit :increment_user_plants_count
  after_create_commit :check_plant_created_achievements
  after_update_commit :resolve_care_due_notifications
  after_destroy_commit :decrement_user_plants_count

  # Triggered by Space#after_update when env shifts — the space callback
  # iterates its plants and runs this. Bypasses `should_recalculate?`
  # which only watches Plant's own columns.
  def recalculate_schedule!
    calculate_schedule
    save!
  end

  # Deletes a rain watering and puts back what it changed. A date that has
  # moved on since (watered again, or edited) is left alone.
  #
  # Only a watering logged since the rain can beat the remembered date. One
  # logged before it was already weighed when that date was set, and may be one
  # the person had corrected.
  #
  # Saved without validation because the date going back is not new input: the
  # 12-month limit would refuse to restore a plant left longer than that.
  def undo_rain_watering!(watering)
    logged_since = care_logs.where(care_type: CareLog::WATERING, performed_at: ..watering.performed_at)
                            .where('created_at > ?', watering.created_at)
    remembered = watering.previous_last_watered_at
    date_left = [remembered, logged_since.maximum(:performed_at)].compact.max

    care_logs.by_rain.where(previous_last_watered_at: watering.performed_at).find_each do |other_rain|
      logged_before_it = logged_since.where(performed_at: ...other_rain.performed_at)
      date_before_it = [remembered, logged_before_it.maximum(:performed_at)].compact.max
      # rubocop:disable-next Rails/SkipsModelValidations -- a log's own 12-month limit must not block the undo
      other_rain.update_columns(previous_last_watered_at: date_before_it)
    end
    watering.destroy!

    self.last_watered_at = date_left if last_watered_at == watering.performed_at
    self.recovering_since = nil if watering.moved_last_watered_at? && recovering_since == watering.performed_at
    save!(validate: false)
  end

  def water_status
    return :unknown unless last_watered_at && calculated_watering_days

    days_until = days_until_water

    if days_until.negative?
      :overdue
    elsif days_until.zero?
      :due_today
    elsif days_until <= WATER_DUE_SOON_DAYS
      :due_soon
    else
      :healthy
    end
  end

  def feed_status
    return :unknown unless last_fed_at && calculated_feeding_days

    days_until = days_until_feed

    if days_until.negative?
      :overdue
    elsif days_until.zero?
      :due_today
    elsif days_until <= FEED_DUE_SOON_DAYS
      :due_soon
    else
      :healthy
    end
  end

  # Water decides whether a plant is in trouble; one that is only behind on
  # feed is watchful.
  def health_state
    return :struggling if water_status == :overdue
    return :thirsty if water_status == :due_today
    return :recovering if recovering?
    return :watchful if water_due_soon_for_schedule? || needs_feed?

    :thriving
  end

  def care_due
    { CareSchedule::WATER => needs_water?, CareSchedule::FEED => needs_feed? }.select { |_kind, needed| needed }.keys
  end

  def needs_water?
    water_status.in?(DUE_STATUSES) && !left_to_rain?
  end

  def needs_feed?
    feed_status.in?(DUE_STATUSES)
  end

  # Measured against the date rain was expected, not today: a plant that comes
  # due after midnight was not part of yesterday's forecast.
  def left_to_rain?
    return false unless next_water_on && space.rain_expected?

    next_water_on.between?(space.rain_expected_on.yesterday, space.rain_expected_on)
  end

  # Calendar days, not elapsed hours, so a card's status agrees with
  # next_*_on and everything built on it (rituals, week dots, calendar).
  def days_until_water
    return nil unless next_water_on

    (next_water_on - Date.current).to_i
  end

  def days_until_feed
    return nil unless next_feed_on

    (next_feed_on - Date.current).to_i
  end

  def next_water_on
    return nil unless last_watered_at && calculated_watering_days

    last_watered_at.to_date + calculated_watering_days.days
  end

  def next_feed_on
    return nil unless last_fed_at && calculated_feeding_days

    last_fed_at.to_date + calculated_feeding_days.days
  end

  # Returns the care tasks (water + feed) due on or before the given
  # date. Each task is a hash the dashboard payload + Today's rituals
  # card can render directly. Drives both the rituals list and the
  # week-view calendar's per-day dots.
  def tasks_on(date)
    tasks = []

    tasks << build_task(kind: CareSchedule::WATER, due_on: next_water_on, target_date: date) if water_due_on?(date)

    tasks << build_task(kind: CareSchedule::FEED, due_on: next_feed_on, target_date: date) if feed_due_on?(date)

    tasks
  end

  # Cumulative: once a care date passes, the task stays due on every later
  # day until it's logged. Rain only takes the watering off today: by tomorrow
  # it may not have come.
  def water_due_on?(date)
    return false unless next_water_on && next_water_on <= date

    date > Date.current || !left_to_rain?
  end

  def feed_due_on?(date)
    next_feed_on.present? && next_feed_on <= date
  end

  def water_overdue_on?(date)
    next_water_on.present? && next_water_on < date
  end

  # Care due-dates for `kind` (one of CareSchedule::CARE_KINDS) falling within [from, to],
  # as { date:, state: } hashes — the forward-looking layer of the journal
  # calendar. An upcoming cadence recurs forward by its interval (a forecast
  # that assumes on-time care); an overdue plant yields a single overdue
  # marker on its (past) due date and does NOT recur, since the next date is
  # unknowable until it's logged again.
  def care_due_between(kind, from, to)
    next_on, interval = care_cadence(kind)
    return [] unless next_on && interval&.positive?

    return overdue_due_dates(next_on, from, to) if next_on < Date.current

    upcoming_due_dates(next_on, interval, from, to)
  end

  # The latest milestone reached by `on`: day 30, day 100, then every year,
  # counted from when the plant was acquired. Latest rather than exact-day,
  # so a missed sweep catches up the next day; `day_count` is the milestone's
  # key, so each one is still earned once.
  def anniversary(on: Date.current)
    start_on = acquired_at || created_at.to_date
    years = on.year - start_on.year
    years -= 1 if start_on + years.years > on

    milestones = ANNIVERSARY_DAYS.map { |days| [start_on + days, nil] }
    milestones << [start_on + years.years, years] if years.positive?
    reached_on, year_count = milestones.select { |milestone_on, _| milestone_on <= on }.max_by(&:first)
    return nil unless reached_on

    { day_count: (reached_on - start_on).to_i, years: year_count }.compact
  end

  def as_json(_options = {})
    {
      id: id,
      nickname: nickname,
      notes: notes,
      space_id: space_id,
      space: space.as_json,
      species: species&.as_json,
      calculated_watering_days: calculated_watering_days,
      calculated_feeding_days: calculated_feeding_days,
      water_status: water_status,
      feed_status: feed_status,
      health_state: health_state,
      care_due: care_due,
      left_to_rain: left_to_rain?,
      days_until_water: days_until_water,
      days_until_feed: days_until_feed,
      last_watered_at: last_watered_at,
      last_fed_at: last_fed_at,
      acquired_at: acquired_at,
      created_at: created_at,
      photo: photo
    }
  end

  def photo
    own_url = latest_photo&.thumbnail_proxy_path
    return { source: OWN_PHOTO, url: own_url } if own_url

    species_url = species&.display_thumbnail_url
    { source: SPECIES_PHOTO, url: species_url } if species_url.present?
  end

  # The slim shape every journal row carries its plant in.
  def journal_summary
    {
      id: id,
      nickname: nickname,
      species: species && { id: species.id, common_name: species.common_name, personality: species.personality }
    }
  end

  private def recovering?
    recovering_since.present? && recovering_since.to_date > Date.current - RECOVERING_DAYS
  end

  # Narrower than the due_soon status: a fixed two days would leave a
  # well-watered plant on a 1 or 2-day schedule never thriving.
  private def water_due_soon_for_schedule?
    return false unless days_until_water

    days_until_water <= [calculated_watering_days / 4, WATER_DUE_SOON_DAYS].min
  end

  # State and label describe the task as it stands today, whichever day is
  # being previewed: a future day's list holds what is already overdue, what
  # is due today, and what comes due by then, and only the middle group is
  # "Due today".
  private def build_task(kind:, due_on:, target_date:)
    today = Date.current
    days_overdue = (today - due_on).to_i
    state, label = if days_overdue.positive?
      [OVERDUE, "#{days_overdue} #{'day'.pluralize(days_overdue)} overdue"]
    elsif days_overdue.zero?
      [DUE_TODAY, 'Due today']
    else
      [SCHEDULED, due_on.strftime('Due %a %-d %b')]
    end

    {
      id: "plant-#{id}-#{kind}",
      kind: kind,
      plant_id: id,
      plant_nickname: nickname,
      personality: species&.personality,
      due_on: due_on,
      due_state: state,
      due_label: label,
      target_date: target_date
    }
  end

  private def care_cadence(kind)
    case kind
    when CareSchedule::WATER then [next_water_on, calculated_watering_days]
    when CareSchedule::FEED then [next_feed_on, calculated_feeding_days]
    end
  end

  private def overdue_due_dates(due_on, from, to)
    # Overdue care is pending *now*, not a past event — surface it on today
    # (the actionable day) so today aggregates everything outstanding, like
    # the Today rituals. `overdue_since` carries the original due date so the
    # calendar can trail red from the missed day up to today. Skip only when
    # today isn't in view (other months).
    return [] unless Date.current.between?(from, to)

    [{ date: Date.current, state: OVERDUE, overdue_since: due_on }]
  end

  private def upcoming_due_dates(next_on, interval, from, to)
    today = Date.current
    dates = []
    intervals_before_window = [((from - next_on) / interval).ceil, 0].max
    date = next_on + (intervals_before_window * interval)
    while date <= to
      state = date == today ? DUE_TODAY : SCHEDULED
      dates << { date: date, state: state }
      date += interval.days
    end
    dates
  end

  private def should_recalculate?
    species.present? && (
      new_record? ||
      species_id_changed? ||
      space_id_changed?
    )
  end

  private def space_must_be_active
    errors.add(:space, :archived) if space&.archived?
  end

  private def set_initial_watered_at
    self.last_watered_at ||= Time.current
  end

  # NotificationsSweeperJob keeps one care-due notification per plant while
  # it stays due; this clears it once care lands. The care anchors are the
  # trigger rather than CareLog because Edit Plant moves them without logging
  # any care, and each branch re-checks status because backdated care can
  # leave the plant still due. A plant left to the rain has no water reminder
  # however it came to be held, a move into a wet space included.
  #
  # Destroyed rather than marked read: a care-due row is a task, and a
  # finished task left sitting in the drawer reads as a bug. The Journal
  # keeps the watering itself, so nothing leaves the record.
  private def resolve_care_due_notifications
    clear_care_due('CareDue::WaterNotifier') if left_to_rain? || (saved_change_to_last_watered_at? && !needs_water?)
    clear_care_due('CareDue::FeedNotifier') if saved_change_to_last_fed_at? && !needs_feed?
  end

  # Destroys the event, which takes its notifications with it. The sweeper
  # treats a surviving event as "this plant already has its row", so leaving
  # one behind would mean the next sweep refreshed a cleared notification
  # back into the drawer instead of starting fresh.
  private def clear_care_due(notifier_type)
    noticed_events.where(type: notifier_type).destroy_all
  end

  private def check_plant_created_achievements
    CheckAchievementsJob.perform_later(
      event: AchievementCatalogue::PLANT_CREATED,
      user_id: user.id,
      source_type: Plant.name,
      source_id: id
    )
  end

  # User.increment_counter / decrement_counter are atomic SQL operations
  # — same machinery Rails' built-in counter_cache uses. Direct
  # counter_cache: true would have been ideal, but Plant -> Space -> User
  # is a through-association which counter_cache doesn't support.
  # rubocop:disable Rails/SkipsModelValidations -- atomic counter, no validations needed
  private def increment_user_plants_count
    User.increment_counter(:plants_count, user.id)
  end

  # Not lock!, which reloads: the count after the delete needs the loaded space.
  private def lock_row
    Plant.lock.where(id: id).pick(:id)
  end

  private def decrement_user_plants_count
    User.decrement_counter(:plants_count, user.id)
  end
  # rubocop:enable Rails/SkipsModelValidations

  # Reads env from the plant's space — Space#after_update re-saves every
  # plant in the space when its env changes, so each plant runs through
  # this callback again with the fresh values.
  private def calculate_schedule
    return unless space

    modifier = 1.0 +
      Space::LIGHT_MODIFIERS.fetch(space.light_level, 0.0) +
      Space::TEMPERATURE_MODIFIERS.fetch(space.temperature_level, 0.0) +
      Space::HUMIDITY_MODIFIERS.fetch(space.humidity_level, 0.0)

    self.calculated_watering_days = [(species.watering_frequency_days * modifier).round, 1].max

    self.calculated_feeding_days = [(species.feeding_frequency_days * modifier).round, 1].max if species.feeding_frequency_days
  end
end
