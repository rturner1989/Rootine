# frozen_string_literal: true

# Shared base for water + feed care-due notifiers. Subclasses define
# `title` only — meta, url and required params are common.
#
# Two subclasses (CareDue::WaterNotifier + CareDue::FeedNotifier) instead
# of one notifier with a `care_kind` discriminator: cleaner dedup queries
# (where type = 'CareDue::WaterNotifier' instead of loading rows +
# filtering in Ruby) and clearer semantics (water and feed are different
# events).
class CareDueNotifier < ApplicationNotifier
  required_param :plant_id
  required_param :days_overdue

  # One row per plant. While a plant stays overdue the daily sweep refreshes
  # the notification it already sent instead of stacking another beside it —
  # ignore a plant for a fortnight and the drawer would otherwise hold
  # fourteen rows for it, each frozen at a different day count.
  #
  # Back to unread and re-dated, because it is a live task again today, not
  # a week-old one the user has already dealt with.
  #
  # Notifications before their event, the order a delete takes them in, so a
  # watering logged at the same moment cannot deadlock with this.
  def self.refresh(event, days_overdue:)
    # rubocop:disable-next Rails/SkipsModelValidations -- Noticed rows, no validations to run
    event.notifications.update_all(read_at: nil, created_at: Time.current, updated_at: Time.current)
    event.update!(params: event.params.merge(days_overdue: days_overdue))
  end

  # Resolution destroys the event, so one surviving here means the plant has
  # been due since the last reminder and already has its row. The lock keeps the
  # daily sweep and the rain check, which can overlap, from each adding one.
  def self.remind(user, plant, days_until:)
    days_overdue = days_until.negative? ? -days_until : 0

    transaction do
      next unless Plant.lock.where(id: plant.id).pick(:id)

      existing = Noticed::Event.find_by(type: name, record: plant)
      next refresh(existing, days_overdue: days_overdue) if existing

      with(record: plant, plant_id: plant.id, plant_nickname: plant.nickname, days_overdue: days_overdue).deliver(user)
    end
  end

  notification_methods do
    def meta
      overdue = params[:days_overdue].to_i
      return 'due today' if overdue.zero?

      "#{overdue} #{'day'.pluralize(overdue)} overdue"
    end

    def url
      "/plants/#{params[:plant_id]}"
    end
  end
end
