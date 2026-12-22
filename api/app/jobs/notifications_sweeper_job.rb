# frozen_string_literal: true

# Drives the derived-event notifiers — CareDue::WaterNotifier and
# CareDue::FeedNotifier — plus the daily-sweep achievement triggers
# (plant anniversaries). Self-action notifiers (plant added, photo
# added) live in the Journal region, not the notifications inbox.
#
# Runs daily via sidekiq-cron. Idempotent — a plant that is still due has
# its existing notification refreshed, never a second one added.
class NotificationsSweeperJob < ApplicationJob
  queue_as :default

  def perform
    User.joins(:plants).distinct.find_each do |user|
      Time.use_zone(user.time_zone) { sweep_user(user) }
    end
  end

  private def sweep_user(user)
    user.plants.includes(:space, :species).find_each do |plant|
      sweep_care_due(user, plant) if user.notify_care_reminders?
      Achievement.check_triggers(event: AchievementCatalogue::DAILY_SWEEP, user: user, source: plant)
    end
  end

  private def sweep_care_due(user, plant)
    CareDue::WaterNotifier.remind(user, plant, days_until: plant.days_until_water) if plant.needs_water?
    CareDue::FeedNotifier.remind(user, plant, days_until: plant.days_until_feed) if plant.needs_feed?
  end
end
