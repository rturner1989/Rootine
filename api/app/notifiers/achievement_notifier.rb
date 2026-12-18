# frozen_string_literal: true

# Generic achievement notifier — fires from Achievement#after_create_commit
# for any catalogue kind whose entry sets `notifier: :achievement`.
# Reads label + emoji from the Achievement record itself, so adding a
# new achievement kind doesn't require a new notifier class.
class AchievementNotifier < ApplicationNotifier
  TITLE = 'Achievement unlocked'
  URL = '/journal?kinds=achievement'

  deliver_by :action_cable do |config|
    config.channel = 'NotificationsChannel'
    config.stream = -> { recipient }
    config.message = -> { as_json }
  end

  required_param :achievement_id

  notification_methods do
    def title
      params[:title] || TITLE
    end

    def meta
      params[:emoji].present? ? "#{params[:emoji]} #{params[:label]}" : params[:label]
    end

    # The Journal, not the source plant: every achievement has a home there,
    # including user-level ones with no plant to open.
    def url = URL
  end
end
