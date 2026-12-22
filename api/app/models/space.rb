# frozen_string_literal: true

# == Schema Information
#
# Table name: spaces
#
#  id                :bigint           not null, primary key
#  archived_at       :datetime
#  category          :string           default("indoor"), not null
#  humidity_level    :string           default("average"), not null
#  icon              :string
#  light_level       :string           default("medium"), not null
#  name              :string           not null
#  open_to_rain      :boolean          default(TRUE), not null
#  plants_count      :integer          default(0), not null
#  rain_expected_on  :date
#  temperature_level :string           default("average"), not null
#  created_at        :datetime         not null
#  updated_at        :datetime         not null
#  user_id           :bigint           not null
#
# Indexes
#
#  index_spaces_on_user_id                  (user_id)
#  index_spaces_on_user_id_and_archived_at  (user_id,archived_at)
#  index_spaces_on_user_id_and_lower_name   (user_id, lower((name)::text)) UNIQUE
#
# Foreign Keys
#
#  fk_rails_...  (user_id => users.id)
#
class Space < ApplicationRecord
  belongs_to :user
  has_many :plants, dependent: :destroy

  ICONS = %w[couch kitchen bed bath desk hallway study conservatory patio balcony garden_bed greenhouse].freeze

  # Outdoor by category, but rain cannot reach them.
  SHELTERED_ICONS = %w[greenhouse].freeze

  # Percent chance of rain in a day from which outdoor watering can wait for it.
  RAIN_EXPECTED_PROBABILITY = 60

  CATEGORY_LABELS = {
    indoor: 'Indoor',
    outdoor: 'Outdoor'
  }.freeze

  # Environment modifiers — applied to the species' base watering /
  # feeding cadence to land at the plant's calculated schedule. Values
  # express "this condition wants the plant watered N% sooner / later".
  # Owned by Space (not Plant) because every plant in a room shares the
  # same window and humidity; per-plant variation was the wrong model.
  LIGHT_MODIFIERS = {
    'low' => 0.2,
    'medium' => 0.0,
    'bright' => -0.15
  }.freeze

  TEMPERATURE_MODIFIERS = {
    'cool' => 0.15,
    'average' => 0.0,
    'warm' => -0.1
  }.freeze

  HUMIDITY_MODIFIERS = {
    'dry' => -0.1,
    'average' => 0.0,
    'humid' => 0.15
  }.freeze

  PRESETS = [
    { name: 'Living Room', icon: 'couch', category: 'indoor' },
    { name: 'Kitchen', icon: 'kitchen', category: 'indoor' },
    { name: 'Bedroom', icon: 'bed', category: 'indoor' },
    { name: 'Bathroom', icon: 'bath', category: 'indoor' },
    { name: 'Office', icon: 'desk', category: 'indoor' },
    { name: 'Hallway', icon: 'hallway', category: 'indoor' },
    { name: 'Study', icon: 'study', category: 'indoor' },
    { name: 'Conservatory', icon: 'conservatory', category: 'indoor' },
    { name: 'Patio', icon: 'patio', category: 'outdoor' },
    { name: 'Balcony', icon: 'balcony', category: 'outdoor' },
    { name: 'Garden bed', icon: 'garden_bed', category: 'outdoor' },
    { name: 'Greenhouse', icon: 'greenhouse', category: 'outdoor' }
  ].map { |preset| preset.merge(open_to_rain: SHELTERED_ICONS.exclude?(preset[:icon])) }.freeze

  enum :category, CATEGORY_LABELS.keys.index_with(&:to_s)

  scope :active, -> { where(archived_at: nil) }
  scope :archived, -> { where.not(archived_at: nil) }
  scope :reached_by_rain, -> { active.outdoor.where(open_to_rain: true) }

  validates :name, presence: true, uniqueness: { scope: :user_id, case_sensitive: false }
  validates :icon, inclusion: { in: ICONS }, allow_blank: true
  validates :category, presence: true
  validates :light_level, inclusion: { in: LIGHT_MODIFIERS.keys }
  validates :temperature_level, inclusion: { in: TEMPERATURE_MODIFIERS.keys }
  validates :humidity_level, inclusion: { in: HUMIDITY_MODIFIERS.keys }
  validates :open_to_rain, inclusion: { in: [true, false] }
  validate :must_be_empty_to_archive, if: :archiving?

  # The column defaults to true, so its value can't say whether one was given.
  before_validation :set_open_to_rain_from_icon, on: :create, unless: :open_to_rain_came_from_user?
  # Otherwise a space closed and reopened the same day would be held again.
  before_save :forget_expected_rain, unless: :reached_by_rain?

  # When a space's env shifts, every plant that lives in it needs a fresh
  # schedule — the modifier hashes flow through Plant#calculate_schedule
  # via the space relationship. Re-saving each plant triggers its own
  # before_save callback rather than recomputing inline here.
  after_update :recalculate_plant_schedules, if: :env_changed?

  def self.level_options
    {
      light: LIGHT_MODIFIERS.keys,
      temperature: TEMPERATURE_MODIFIERS.keys,
      humidity: HUMIDITY_MODIFIERS.keys
    }
  end

  def archive
    update(archived_at: Time.current)
  end

  def unarchive
    update(archived_at: nil)
  end

  def archived?
    archived_at.present?
  end

  def reached_by_rain?
    !archived? && outdoor? && open_to_rain?
  end

  # In force on its date and into the next morning, until the hour the rain job
  # decides again, so a hold does not lapse at midnight.
  def rain_expected?
    return false unless rain_expected_on && reached_by_rain?
    return true if rain_expected_on == Date.current

    rain_expected_on == Date.yesterday && Time.current.hour < User::RAIN_CHECK_HOUR
  end

  def as_json(_options = {})
    {
      id: id,
      name: name,
      icon: icon,
      category: category,
      light_level: light_level,
      temperature_level: temperature_level,
      humidity_level: humidity_level,
      open_to_rain: open_to_rain,
      archived_at: archived_at,
      plants_count: plants_count,
      created_at: created_at
    }
  end

  private def set_open_to_rain_from_icon
    self.open_to_rain = SHELTERED_ICONS.exclude?(icon)
  end

  private def forget_expected_rain
    self.rain_expected_on = nil
  end

  private def env_changed?
    saved_change_to_light_level? || saved_change_to_temperature_level? || saved_change_to_humidity_level?
  end

  private def archiving?
    will_save_change_to_archived_at?(from: nil)
  end

  # Archived spaces drop out of House and the pickers, but their plants stay
  # on Today and keep getting notified, so archiving a space with plants would
  # leave care due on plants nobody can find.
  private def must_be_empty_to_archive
    errors.add(:base, :has_plants) if plants.exists?
  end

  private def recalculate_plant_schedules
    plants.find_each(&:recalculate_schedule!)
  end
end
