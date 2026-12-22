# frozen_string_literal: true

# == Schema Information
#
# Table name: care_logs
#
#  id                       :bigint           not null, primary key
#  care_type                :string           not null
#  narration                :string
#  notes                    :string
#  performed_at             :datetime         not null
#  previous_last_watered_at :datetime
#  created_at               :datetime         not null
#  updated_at               :datetime         not null
#  plant_id                 :bigint           not null
#  rain_day_id              :bigint
#
# Indexes
#
#  index_care_logs_on_plant_id                   (plant_id)
#  index_care_logs_on_plant_id_and_performed_at  (plant_id,performed_at)
#  index_care_logs_on_rain_day_id_and_plant_id   (rain_day_id,plant_id) UNIQUE WHERE (rain_day_id IS NOT NULL)
#
# Foreign Keys
#
#  fk_rails_...  (plant_id => plants.id)
#  fk_rails_...  (rain_day_id => rain_days.id)
#
class CareLog < ApplicationRecord
  belongs_to :plant
  belongs_to :rain_day, optional: true

  WATERING = 'watering'
  FEEDING = 'feeding'
  SOURCE_USER = 'user'
  SOURCE_RAIN = 'rain'
  NARRATION_MAX_LENGTH = 255
  CARE_TYPES = [WATERING, FEEDING].freeze
  PLANT_ANCHORS = { WATERING => :last_watered_at, FEEDING => :last_fed_at }.freeze

  attribute :performed_on, :date

  scope :chronological, -> { order(performed_at: :desc) }
  scope :by_person, -> { where(rain_day_id: nil) }
  scope :by_rain, -> { where.not(rain_day_id: nil) }

  validates :care_type, presence: true, inclusion: { in: CARE_TYPES }
  validates :performed_at, presence: true
  validates :performed_at, comparison: { less_than_or_equal_to: -> { Time.current }, message: :in_future }, allow_nil: true
  validates :performed_at,
            comparison: { greater_than_or_equal_to: -> { Plant::ANCHOR_LOOKBACK.ago }, message: :older_than_lookback },
            allow_nil: true
  validates :narration, length: { maximum: NARRATION_MAX_LENGTH }
  validate :performed_on_is_a_date

  before_validation :set_performed_at, on: :create
  # Before the save, so before created_at is set: a log that had to wait for a
  # rainy day being recorded or undone must count as logged after it.
  before_save :lock_plant, if: :new_record?
  before_create :remember_last_watered_at, if: :rain_day
  after_create :advance_plant_anchor
  after_create_commit :update_user_aggregates, unless: :rain_day
  after_create_commit :check_care_logged_achievements, unless: :rain_day

  def as_json(_options = {})
    {
      id: id,
      care_type: care_type,
      performed_at: performed_at,
      notes: notes,
      narration: narration,
      source: source,
      rainfall_mm: rain_day&.rainfall_mm&.to_f,
      created_at: created_at
    }
  end

  def source
    rain_day ? SOURCE_RAIN : SOURCE_USER
  end

  # Whether this rain watering replaced the plant's last-watered date, rather
  # than finding one as late or later already there.
  def moved_last_watered_at?
    previous_last_watered_at.nil? || previous_last_watered_at < performed_at
  end

  private def set_performed_at
    self.performed_at ||= performed_on_time || Time.current
  end

  # The client sends the day the user picked and the server picks the
  # moment, so a device clock that's off can't move the log. Today means
  # now; an earlier day is noon in the user's zone (the request runs inside
  # it), well clear of either midnight.
  private def performed_on_time
    return unless performed_on.is_a?(Date)
    return Time.current if performed_on == Date.current

    performed_on.in_time_zone.noon
  end

  private def performed_on_is_a_date
    errors.add(:performed_on, :invalid) if performed_on_before_type_cast.present? && !performed_on.is_a?(Date)
  end

  # Also reads the plant again: rain may have moved its date since it was loaded.
  private def lock_plant
    plant.lock!
  end

  # Remembered even when the anchor stays put: if the watering it found there
  # is itself undone later, this is where its earlier date is kept.
  private def remember_last_watered_at
    self.previous_last_watered_at = plant.last_watered_at
  end

  # Forward-only so that backfilling an older watering into the journal
  # can't pull the schedule back. Edit Plant writes the anchors directly
  # and may still move them backwards; that's the user correcting the record.
  private def advance_plant_anchor
    anchor = PLANT_ANCHORS.fetch(care_type)
    current_anchor = plant.public_send(anchor)
    return if current_anchor && current_anchor > performed_at

    plant_updates = { anchor => performed_at }
    # Read before the anchor moves: afterwards nothing says the plant was late.
    plant_updates[:recovering_since] = performed_at if care_type == WATERING && plant.water_overdue_on?(performed_at.to_date)
    plant.update!(plant_updates)
  end

  private def check_care_logged_achievements
    CheckAchievementsJob.perform_later(
      event: AchievementCatalogue::CARE_LOGGED,
      user_id: plant.user.id,
      source_type: CareLog.name,
      source_id: id
    )
  end

  # increment_counter is the atomic SQL op Rails' built-in counter_cache
  # uses — Plant -> Space -> User is a through-association so direct
  # counter_cache: true wouldn't work. Streak update is custom logic
  # (not a simple counter), runs after the increment.
  # rubocop:disable-next Rails/SkipsModelValidations -- atomic counter, no validations needed
  private def update_user_aggregates
    user = plant.user
    User.increment_counter(:care_logs_count, user.id)
    user.reload.bump_care_streak_for_today!
  end
end
