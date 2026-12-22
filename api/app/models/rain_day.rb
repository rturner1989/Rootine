# frozen_string_literal: true

# == Schema Information
#
# Table name: rain_days
#
#  id           :bigint           not null, primary key
#  dismissed_at :datetime
#  fell_on      :date             not null
#  occurred_at  :datetime         not null
#  rainfall_mm  :decimal(5, 1)    not null
#  created_at   :datetime         not null
#  updated_at   :datetime         not null
#  user_id      :bigint           not null
#
# Indexes
#
#  index_rain_days_on_user_id_and_fell_on      (user_id,fell_on) UNIQUE
#  index_rain_days_on_user_id_and_occurred_at  (user_id,occurred_at)
#
# Foreign Keys
#
#  fk_rails_...  (user_id => users.id)
#
class RainDay < ApplicationRecord
  # Millimetres in a day from which rain counts as a watering.
  WATERING_RAINFALL_MM = 5

  belongs_to :user
  has_many :care_logs, dependent: :destroy
  has_many :noticed_events, as: :record, class_name: 'Noticed::Event', dependent: :destroy

  scope :undismissed, -> { where(dismissed_at: nil) }

  validates :fell_on, presence: true, uniqueness: { scope: :user_id }
  validates :rainfall_mm, numericality: { greater_than: 0 }
  validates :occurred_at, presence: true

  # Yesterday is the saved location's, from the forecast itself: the person may
  # be in another zone, where that day is not over or is already older.
  def self.record_yesterday(user:, weather:)
    yesterday = weather[:today].yesterday
    rainfall_mm = weather[:days].dig(yesterday, :rainfall_mm)
    return if rainfall_mm.nil? || rainfall_mm < WATERING_RAINFALL_MM

    record(user: user, fell_on: yesterday, rainfall_mm: rainfall_mm, occurred_at: yesterday.in_time_zone(weather[:time_zone]).noon)
  end

  # Waters every plant the rain could reach. Returns nil, recording nothing,
  # when there was no such plant or the date is already recorded; a dismissed
  # day still counts as recorded, so undoing one is final.
  #
  # "Overdue" compares the user's calendar days, and a job has no zone set.
  def self.record(user:, fell_on:, rainfall_mm:, occurred_at:)
    occurred_at = [occurred_at, Time.current].min

    Time.use_zone(user.time_zone) do
      transaction do
        plants = user.plants.merge(Space.reached_by_rain).where(created_at: ...occurred_at).in_lock_order.to_a
        next if plants.empty? || user.rain_days.exists?(fell_on: fell_on)

        user.rain_days.create!(fell_on: fell_on, rainfall_mm: rainfall_mm, occurred_at: occurred_at).tap do |rain_day|
          rain_day.water(plants)
        end
      end
    end
  end

  def water(plants)
    plants.each do |plant|
      plant.care_logs.create!(care_type: CareLog::WATERING, performed_at: occurred_at, rain_day: self)
    end
    notify_user(plant_count: plants.size)
  end

  # Raises RecordNotFound when the day is already dismissed, so the second of
  # two simultaneous undo clicks, which waited on the lock, is a 404 as well.
  def dismiss!
    with_lock do
      raise ActiveRecord::RecordNotFound if dismissed_at?

      plants = Plant.where(id: care_logs.select(:plant_id)).in_lock_order.index_by(&:id)
      care_logs.to_a.each { |watering| plants.fetch(watering.plant_id).undo_rain_watering!(watering) }
      noticed_events.destroy_all
      update!(dismissed_at: Time.current)
    end
  end

  # Saved with the rainy day, but pushed only once it has committed: Noticed
  # enqueues its delivery straight away, inside the transaction.
  private def notify_user(plant_count:)
    return unless user.notify_care_reminders?

    note = RainDayNotifier.with(
      record: self,
      rain_day_id: id,
      fell_on: fell_on,
      plant_count: plant_count,
      rainfall_mm: rainfall_mm.to_f
    ).deliver(user, enqueue_job: false)
    ActiveRecord.after_all_transactions_commit { Noticed::EventJob.perform_later(note) }
  end
end
