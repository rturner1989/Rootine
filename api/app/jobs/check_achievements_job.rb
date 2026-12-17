# frozen_string_literal: true

# Async entry to Achievement.check_triggers — model callbacks enqueue this
# job rather than dispatching synchronously, so CareLog#create returns in
# milliseconds and achievement evaluation happens shortly after.
class CheckAchievementsJob < ApplicationJob
  queue_as :default

  def perform(event:, user_id:, source_type: nil, source_id: nil)
    user = User.find_by(id: user_id)
    return unless user

    source = source_type && source_id ? source_type.constantize.find_by(id: source_id) : nil
    Achievement.check_triggers(event: event, user: user, source: source)
  end
end
